// Verifier programs for the go-security-stdlib fix pass (2026-12-02).
package main

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"
)

func main() {
	switch os.Args[1] {
	case "tls":
		runTLS()
	case "httpsec":
		runHTTPSec()
	case "zip":
		runZip()
	case "o1":
		runO1()
	case "o1srv":
		runO1Srv()
	case "o1cli":
		runO1Cli()
	case "o7":
		runO7()
	case "regexp":
		runRegexp()
	}
}

// ---------- TLS ClientHello ----------
func selfSigned() (tls.Certificate, *x509.Certificate) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		panic(err)
	}
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(1),
		Subject:      pkix.Name{CommonName: "localhost"},
		DNSNames:     []string{"localhost"},
		NotBefore:    time.Now().Add(-time.Hour),
		NotAfter:     time.Now().Add(time.Hour),
		IsCA:         true,
		KeyUsage:     x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign,
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		BasicConstraintsValid: true,
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		panic(err)
	}
	leaf, _ := x509.ParseCertificate(der)
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key, Leaf: leaf}, leaf
}

func runTLS() {
	cert, leaf := selfSigned()
	var mu sync.Mutex
	var infos []*tls.ClientHelloInfo
	srvCfg := &tls.Config{
		Certificates: []tls.Certificate{cert},
		GetConfigForClient: func(chi *tls.ClientHelloInfo) (*tls.Config, error) {
			mu.Lock()
			infos = append(infos, chi)
			mu.Unlock()
			return nil, nil
		},
	}
	ln, err := tls.Listen("tcp", "127.0.0.1:0", srvCfg)
	if err != nil {
		panic(err)
	}
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go func() {
				c.(*tls.Conn).Handshake()
				io.Copy(io.Discard, c)
				c.Close()
			}()
		}
	}()
	pool := x509.NewCertPool()
	pool.AddCert(leaf)
	conn, err := tls.Dial("tcp", ln.Addr().String(), &tls.Config{RootCAs: pool, ServerName: "localhost"})
	if err != nil {
		fmt.Println("dial error:", err)
		return
	}
	st := conn.ConnectionState()
	conn.Close()
	fmt.Printf("negotiated version=%s suite=%s curve=%v\n", tls.VersionName(st.Version), tls.CipherSuiteName(st.CipherSuite), st.CurveID)
	mu.Lock()
	chi := infos[0]
	mu.Unlock()
	var all, v12, v13 []string
	for _, id := range chi.CipherSuites {
		n := tls.CipherSuiteName(id)
		all = append(all, n)
		if id >= 0x1301 && id <= 0x1305 {
			v13 = append(v13, n)
		} else {
			v12 = append(v12, n)
		}
	}
	fmt.Printf("ClientHello suites total=%d tls1.2=%d tls1.3=%d\n", len(all), len(v12), len(v13))
	fmt.Printf("  tls1.2: %v\n  tls1.3: %v\n", v12, v13)
	fmt.Printf("ClientHello curves=%v\n", chi.SupportedCurves)
	var vers []string
	for _, v := range chi.SupportedVersions {
		vers = append(vers, tls.VersionName(v))
	}
	fmt.Printf("ClientHello versions=%v\n", vers)
}

// ---------- MaxBytesReader and ParseForm ----------
func runHTTPSec() {
	mux := http.NewServeMux()
	mux.HandleFunc("/max", func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 1024)
		_, err := io.ReadAll(r.Body)
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			fmt.Printf("  /max handler err=%q Limit=%d\n", err, mbe.Limit)
			http.Error(w, "request body too large", http.StatusRequestEntityTooLarge)
			return
		}
		fmt.Fprint(w, "ok")
	})
	mux.HandleFunc("/maxignore", func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 1024)
		_, err := io.ReadAll(r.Body)
		fmt.Printf("  /maxignore handler err=%q (ignored)\n", err)
		fmt.Fprint(w, "ok")
	})
	mux.HandleFunc("/form", func(w http.ResponseWriter, r *http.Request) {
		err := r.ParseForm()
		fmt.Fprint(w, err)
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()
	body := strings.Repeat("x", 4008)
	for _, p := range []string{"/max", "/maxignore"} {
		resp, err := http.Post(srv.URL+p, "application/octet-stream", strings.NewReader(body))
		if err != nil {
			fmt.Println(p, "error", err)
			continue
		}
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
		fmt.Printf("%s body=%d -> status=%d resp.Close=%v\n", p, len(body), resp.StatusCode, resp.Close)
	}
	for _, n := range []int{9437184, 10000001, 10485760, 10485761, 11534336} {
		b := "a=" + strings.Repeat("x", n-2)
		resp, err := http.Post(srv.URL+"/form", "application/x-www-form-urlencoded", strings.NewReader(b))
		if err != nil {
			fmt.Println("form", n, "error", err)
			continue
		}
		out, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		fmt.Printf("ParseForm body=%d bytes -> %s\n", n, out)
	}
}

// ---------- os.Root extraction ----------
func extract(dest string, zr *zip.Reader) error {
	root, err := os.OpenRoot(dest)
	if err != nil {
		return err
	}
	defer root.Close()
	for _, f := range zr.File {
		if !filepath.IsLocal(f.Name) {
			return fmt.Errorf("unsafe path %q", f.Name)
		}
		if err := root.MkdirAll(filepath.Dir(f.Name), 0o755); err != nil {
			return err
		} // Go ≥ 1.25
		out, err := root.Create(f.Name)
		if err != nil {
			return err
		}
		rc, err := f.Open()
		if err != nil {
			out.Close()
			return err
		}
		_, err = io.Copy(out, rc)
		rc.Close()
		out.Close()
		if err != nil {
			return err
		}
		fmt.Printf("  extracted %s\n", f.Name)
	}
	return nil
}

func runZip() {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, n := range []string{"ok.txt", "sub/dir/file.txt", "../escape.txt", "after.txt"} {
		w, _ := zw.Create(n)
		w.Write([]byte("data " + n))
	}
	zw.Close()
	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	fmt.Printf("zip.NewReader default GODEBUG: err=%v entries=%d\n", err, len(zr.File))

	d0, _ := os.MkdirTemp("", "plain")
	r0, _ := os.OpenRoot(d0)
	f, err := r0.Create("sub/file.txt")
	fmt.Printf("root.Create(\"sub/file.txt\") without MkdirAll: err=%v\n", err)
	if f != nil {
		f.Close()
	}
	r0.Close()

	d, _ := os.MkdirTemp("", "ext")
	err = extract(d, zr)
	fmt.Printf("extract loop returned: %v\n", err)
	for _, p := range []string{"ok.txt", "sub/dir/file.txt", "after.txt"} {
		_, serr := os.Stat(filepath.Join(d, p))
		fmt.Printf("  %s exists=%v\n", p, serr == nil)
	}
	_, serr := os.Stat(filepath.Join(filepath.Dir(d), "escape.txt"))
	fmt.Printf("  ../escape.txt exists outside=%v\n", serr == nil)
}

// ---------- GB-O1 goroutines ----------
func settle() int {
	time.Sleep(300 * time.Millisecond)
	runtime.GC()
	return runtime.NumGoroutine()
}

func hundred(url string, mk func() *http.Transport) []*http.Transport {
	var keep []*http.Transport
	for i := 0; i < 100; i++ {
		tr := mk()
		keep = append(keep, tr)
		c := &http.Client{Transport: tr}
		resp, err := c.Get(url)
		if err != nil {
			panic(err)
		}
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
	}
	return keep
}

var kinds = []struct {
	name string
	mk   func() *http.Transport
}{
	{"&http.Transport{}", func() *http.Transport { return &http.Transport{} }},
	{"DefaultTransport.Clone()", func() *http.Transport { return http.DefaultTransport.(*http.Transport).Clone() }},
}

func runO1() {
	for _, k := range kinds {
		var mu sync.Mutex
		conns := 0
		srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "hi") }))
		srv.Config.ConnState = func(c net.Conn, s http.ConnState) {
			if s == http.StateNew {
				mu.Lock()
				conns++
				mu.Unlock()
			}
		}
		srv.Start()
		before := settle()
		keep := hundred(srv.URL, k.mk)
		after := settle()
		mu.Lock()
		fmt.Printf("in-process server, %s per request: server conns=%d goroutines +%d\n", k.name, conns, after-before)
		mu.Unlock()
		for _, t := range keep {
			t.CloseIdleConnections()
		}
		srv.Close()
	}
}

func runO1Srv() {
	ln, err := net.Listen("tcp", "127.0.0.1:18081")
	if err != nil {
		panic(err)
	}
	http.Serve(ln, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "hi") }))
}

func runO1Cli() {
	self, _ := os.Executable()
	cmd := exec.Command(self, "o1srv")
	if err := cmd.Start(); err != nil {
		panic(err)
	}
	defer cmd.Process.Kill()
	for i := 0; i < 50; i++ {
		if c, err := net.Dial("tcp", "127.0.0.1:18081"); err == nil {
			c.Close()
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	for _, k := range kinds {
		before := settle()
		keep := hundred("http://127.0.0.1:18081/", k.mk)
		after := settle()
		fmt.Printf("server in a separate process, %s per request: client goroutines +%d\n", k.name, after-before)
		for _, t := range keep {
			t.CloseIdleConnections()
		}
	}
}

// ---------- GB-O7 shutdown order ----------
func runO7() {
	start := time.Now()
	logf := func(f string, a ...any) { fmt.Printf("%4dms "+f+"\n", append([]any{time.Since(start).Milliseconds()}, a...)...) }
	srv := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(300 * time.Millisecond)
		fmt.Fprint(w, "done")
	})}
	ln, _ := net.Listen("tcp", "127.0.0.1:0")
	var wg sync.WaitGroup
	wg.Add(3)
	go func() {
		defer wg.Done()
		err := srv.Serve(ln)
		logf("Serve returned %v (ErrServerClosed=%v)", err, errors.Is(err, http.ErrServerClosed))
	}()
	go func() {
		defer wg.Done()
		resp, err := http.Get("http://" + ln.Addr().String())
		if err != nil {
			logf("client error %v", err)
			return
		}
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
		logf("client got %d", resp.StatusCode)
	}()
	time.Sleep(50 * time.Millisecond)
	go func() {
		defer wg.Done()
		logf("Shutdown called")
		err := srv.Shutdown(context.Background())
		logf("Shutdown returned %v", err)
	}()
	wg.Wait()
}

// ---------- regexp error texts ----------
func runRegexp() {
	for _, p := range []string{`(a)\1`, `a(?=b)`, `(?<!a)b`, `a{1001}`, `(`} {
		_, err := regexp.Compile(p)
		fmt.Printf("Compile(%q): %v\n", p, err)
	}
	bal := strings.Repeat("(", 3000) + "a" + strings.Repeat(")", 3000)
	_, err := regexp.Compile(bal)
	s := err.Error()
	fmt.Printf("balanced 3000: len=%d head=%q tail=%q\n", len(s), s[:min(70, len(s))], s[max(0, len(s)-20):])
	unbal := strings.Repeat("(", 3000)
	_, err = regexp.Compile(unbal)
	s = err.Error()
	fmt.Printf("unbalanced 3000: len=%d head=%q tail=%q\n", len(s), s[:min(70, len(s))], s[max(0, len(s)-20):])
	// depth threshold
	for _, d := range []int{999, 1000, 1001} {
		_, err := regexp.Compile(strings.Repeat("(", d) + "a" + strings.Repeat(")", d))
		msg := "<nil>"
		if err != nil {
			msg = err.Error()[:min(60, len(err.Error()))]
		}
		fmt.Printf("balanced depth %d: %s\n", d, msg)
	}
	func() {
		defer func() { fmt.Printf("MustCompile(\"(\") panic: %v\n", recover()) }()
		regexp.MustCompile(`(`)
	}()
}
