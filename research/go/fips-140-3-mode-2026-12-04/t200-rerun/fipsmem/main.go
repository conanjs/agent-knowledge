// fipsmem prints resident-memory counters of its own process at three points:
// at the start of main, after one crypto/rand.Read, and after one TLS
// handshake over loopback. For the 32 MiB entropy buffer of the v1.26.0 Go
// Cryptographic Module (symbol .../drbg.memory), it also counts how many of the
// buffer's pages are resident, from /proc/self/pagemap, using the address and
// size passed in DRBG_ADDR and DRBG_SIZE (hex, from go tool nm). Linux only.
// T-200 re-run, case G3. Standard library only. Nothing is timed.
package main

import (
	"bufio"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/fips140"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/binary"
	"fmt"
	"math/big"
	"os"
	"strconv"
	"strings"
	"time"
)

func statusLines() string {
	f, err := os.Open("/proc/self/status")
	if err != nil {
		return "status error: " + err.Error()
	}
	defer f.Close()
	var out []string
	s := bufio.NewScanner(f)
	for s.Scan() {
		k, v, ok := strings.Cut(s.Text(), ":")
		if !ok {
			continue
		}
		switch k {
		case "VmRSS", "VmHWM", "RssAnon", "RssFile", "VmData":
			out = append(out, k+"="+strings.Join(strings.Fields(v), " "))
		}
	}
	return strings.Join(out, " ")
}

// residentPages reads one 8-byte pagemap entry per page; bit 63 = present.
func residentPages(addr, size uint64) string {
	if size == 0 {
		return "drbg.memory: no symbol in this binary"
	}
	ps := uint64(os.Getpagesize())
	first, last := addr/ps, (addr+size-1)/ps
	f, err := os.Open("/proc/self/pagemap")
	if err != nil {
		return "pagemap error: " + err.Error()
	}
	defer f.Close()
	buf := make([]byte, 8*(last-first+1))
	if _, err := f.ReadAt(buf, int64(first*8)); err != nil {
		return "pagemap read error: " + err.Error()
	}
	present := 0
	for i := 0; i < len(buf); i += 8 {
		if binary.LittleEndian.Uint64(buf[i:])&(1<<63) != 0 {
			present++
		}
	}
	return fmt.Sprintf("drbg.memory pages resident=%d of %d (page %d B, %d KiB resident)",
		present, last-first+1, ps, uint64(present)*ps/1024)
}

func report(stage string, addr, size uint64) {
	fmt.Printf("[%s] %s | %s\n", stage, statusLines(), residentPages(addr, size))
}

func handshake() error {
	k, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	t := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "localhost"},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour),
		DNSNames: []string{"localhost"}, IsCA: true, BasicConstraintsValid: true,
		KeyUsage: x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}}
	der, err := x509.CreateCertificate(rand.Reader, t, t, &k.PublicKey, k)
	if err != nil {
		return err
	}
	c, _ := x509.ParseCertificate(der)
	pool := x509.NewCertPool()
	pool.AddCert(c)
	ln, err := tls.Listen("tcp", "127.0.0.1:0", &tls.Config{Certificates: []tls.Certificate{{Certificate: [][]byte{der}, PrivateKey: k}}})
	if err != nil {
		return err
	}
	defer ln.Close()
	srvErr := make(chan error, 1)
	go func() {
		sc, err := ln.Accept()
		if err != nil {
			srvErr <- err
			return
		}
		defer sc.Close()
		srvErr <- sc.(*tls.Conn).Handshake()
	}()
	cc, err := tls.Dial("tcp", ln.Addr().String(), &tls.Config{RootCAs: pool, ServerName: "localhost"})
	if err != nil {
		return fmt.Errorf("client: %v | server: %v", err, <-srvErr)
	}
	st := cc.ConnectionState()
	cc.Close()
	fmt.Printf("  handshake ok version=%s suite=%s curve=%v | server: %v\n",
		tls.VersionName(st.Version), tls.CipherSuiteName(st.CipherSuite), st.CurveID, <-srvErr)
	return nil
}

func main() {
	addr, _ := strconv.ParseUint(os.Getenv("DRBG_ADDR"), 16, 64)
	size, _ := strconv.ParseUint(os.Getenv("DRBG_SIZE"), 10, 64)
	report("start", addr, size)
	fmt.Printf("  fips140.Enabled()=%v Version()=%q GODEBUG=%q\n", fips140.Enabled(), fips140.Version(), os.Getenv("GODEBUG"))
	if _, err := rand.Read(make([]byte, 32)); err != nil {
		fmt.Println("  rand.Read error:", err)
	}
	report("after rand.Read 32 B", addr, size)
	if err := handshake(); err != nil {
		fmt.Println("  handshake error:", err)
	}
	report("after TLS handshake", addr, size)
}
