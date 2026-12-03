package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"time"
)

func mkCA() (*x509.Certificate, *ecdsa.PrivateKey) {
	k, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tpl := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "lab CA"},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour),
		IsCA: true, BasicConstraintsValid: true, KeyUsage: x509.KeyUsageCertSign}
	der, _ := x509.CreateCertificate(rand.Reader, tpl, tpl, &k.PublicKey, k)
	c, _ := x509.ParseCertificate(der)
	return c, k
}

func mkLeaf(ca *x509.Certificate, cak *ecdsa.PrivateKey) tls.Certificate {
	k, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tpl := &x509.Certificate{SerialNumber: big.NewInt(2), Subject: pkix.Name{CommonName: "example.com"},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour),
		DNSNames: []string{"example.com", "*.example.com"}, IPAddresses: []net.IP{net.ParseIP("127.0.0.1"), net.IPv6loopback},
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, KeyUsage: x509.KeyUsageDigitalSignature}
	der, _ := x509.CreateCertificate(rand.Reader, tpl, ca, &k.PublicKey, cak)
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: k}
}

var lastHello *tls.ClientHelloInfo

func server(leaf tls.Certificate, mod func(*tls.Config)) *httptest.Server {
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "ok") }))
	cfg := &tls.Config{Certificates: []tls.Certificate{leaf}}
	cfg.GetConfigForClient = func(h *tls.ClientHelloInfo) (*tls.Config, error) { lastHello = h; return nil, nil }
	if mod != nil {
		mod(cfg)
	}
	srv.TLS = cfg
	srv.StartTLS()
	return srv
}

func get(srv *httptest.Server, cfg *tls.Config) {
	tr := &http.Transport{TLSClientConfig: cfg}
	c := &http.Client{Transport: tr, Timeout: 5 * time.Second}
	resp, err := c.Get(srv.URL)
	if err != nil {
		fmt.Println("   err:", err)
		return
	}
	defer resp.Body.Close()
	cs := resp.TLS
	fmt.Printf("   %s %s %s %v\n", resp.Status, tls.VersionName(cs.Version), tls.CipherSuiteName(cs.CipherSuite), cs.CurveID)
}

func main() {
	ca, cak := mkCA()
	leaf := mkLeaf(ca, cak)
	pool := x509.NewCertPool()
	pool.AddCert(ca)

	s := server(leaf, nil)
	fmt.Println("default client, private CA:")
	get(s, &tls.Config{})
	fmt.Println("RootCAs pool:")
	get(s, &tls.Config{RootCAs: pool})
	if h := lastHello; h != nil {
		fmt.Printf("   ClientHello versions=%x suites(%d)=", h.SupportedVersions, len(h.CipherSuites))
		n12 := 0
		for _, cs := range h.CipherSuites {
			fmt.Print(tls.CipherSuiteName(cs), " ")
			if cs>>8 != 0x13 {
				n12++
			}
		}
		fmt.Printf("\n   TLS1.2-only suites=%d curves=%v\n", n12, h.SupportedCurves)
	}
	fmt.Println("RootCAs pool, ServerName api.internal.test:")
	get(s, &tls.Config{RootCAs: pool, ServerName: "api.internal.test"})
	fmt.Println("InsecureSkipVerify, ServerName api.internal.test:")
	get(s, &tls.Config{InsecureSkipVerify: true, ServerName: "api.internal.test"})
	fmt.Println("client MaxVersion TLS1.1:")
	get(s, &tls.Config{RootCAs: pool, MinVersion: tls.VersionTLS10, MaxVersion: tls.VersionTLS11})
	fmt.Println("client CurvePreferences [X25519]:")
	get(s, &tls.Config{RootCAs: pool, CurvePreferences: []tls.CurveID{tls.X25519}})
	fmt.Println("client CurvePreferences [MLKEM1024]:")
	get(s, &tls.Config{RootCAs: pool, CurvePreferences: []tls.CurveID{tls.MLKEM1024}})
	s.Close()

	s = server(leaf, func(c *tls.Config) { c.MinVersion = tls.VersionTLS10 })
	fmt.Println("server MinVersion TLS1.0, client max TLS1.1:")
	get(s, &tls.Config{RootCAs: pool, MinVersion: tls.VersionTLS10, MaxVersion: tls.VersionTLS11})
	s.Close()

	s = server(leaf, func(c *tls.Config) { c.CipherSuites = []uint16{tls.TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384} })
	fmt.Println("server CipherSuites [ECDHE_ECDSA_AES_256_GCM], default client:")
	get(s, &tls.Config{RootCAs: pool})
	fmt.Println("same server, client MaxVersion TLS1.2:")
	get(s, &tls.Config{RootCAs: pool, MaxVersion: tls.VersionTLS12})
	s.Close()

	// session resumption
	s = server(leaf, nil)
	for _, cache := range []tls.ClientSessionCache{nil, tls.NewLRUClientSessionCache(8)} {
		cfg := &tls.Config{RootCAs: pool, ClientSessionCache: cache}
		var res []bool
		for range 2 {
			conn, err := tls.Dial("tcp", s.Listener.Addr().String(), cfg)
			if err != nil {
				fmt.Println("dial", err)
				break
			}
			conn.Write([]byte("GET / HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n"))
			io.ReadAll(conn)
			res = append(res, conn.ConnectionState().DidResume)
			conn.Close()
		}
		fmt.Printf("session cache=%v DidResume=%v\n", cache != nil, res)
	}
	s.Close()
	fmt.Println("GODEBUG", os.Getenv("GODEBUG"))
}
