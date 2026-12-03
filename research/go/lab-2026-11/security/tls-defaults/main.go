// What a default crypto/tls client offers and what a default server accepts, in Go 1.27.4.
package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"fmt"
	"math/big"
	"net"
	"time"
)

func selfSigned(key any, pub any) (tls.Certificate, *x509.CertPool) {
	tmpl := &x509.Certificate{
		SerialNumber:          big.NewInt(1),
		Subject:               pkix.Name{CommonName: "lab server"},
		NotBefore:             time.Now().Add(-time.Hour),
		NotAfter:              time.Now().Add(time.Hour),
		DNSNames:              []string{"localhost"},
		IPAddresses:           []net.IP{net.IPv4(127, 0, 0, 1)},
		KeyUsage:              x509.KeyUsageDigitalSignature | x509.KeyUsageKeyEncipherment | x509.KeyUsageCertSign,
		ExtKeyUsage:           []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		BasicConstraintsValid: true,
		IsCA:                  true,
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, pub, key)
	if err != nil {
		panic(err)
	}
	leaf, _ := x509.ParseCertificate(der)
	pool := x509.NewCertPool()
	pool.AddCert(leaf)
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key, Leaf: leaf}, pool
}

type result struct {
	cs        tls.ConnectionState
	clientErr error
	serverErr error
}

func handshake(srvCfg, cliCfg *tls.Config) result {
	ln, err := tls.Listen("tcp", "127.0.0.1:0", srvCfg)
	if err != nil {
		panic(err)
	}
	defer ln.Close()
	serr := make(chan error, 1)
	go func() {
		c, err := ln.Accept()
		if err != nil {
			serr <- err
			return
		}
		defer c.Close()
		serr <- c.(*tls.Conn).Handshake()
	}()
	conn, err := tls.Dial("tcp", ln.Addr().String(), cliCfg)
	var r result
	r.clientErr = err
	if err == nil {
		r.cs = conn.ConnectionState()
		conn.Close()
	}
	r.serverErr = <-serr
	return r
}

func show(label string, r result) {
	if r.clientErr != nil || r.serverErr != nil {
		fmt.Printf("%-46s client err: %v | server err: %v\n", label, r.clientErr, r.serverErr)
		return
	}
	fmt.Printf("%-46s %s, %s, %v\n", label, tls.VersionName(r.cs.Version), tls.CipherSuiteName(r.cs.CipherSuite), r.cs.CurveID)
}

func main() {
	ecKey, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	ecCert, ecPool := selfSigned(ecKey, &ecKey.PublicKey)
	rsaKey, _ := rsa.GenerateKey(rand.Reader, 2048)
	rsaCert, rsaPool := selfSigned(rsaKey, &rsaKey.PublicKey)

	fmt.Println("== 1. What a default Go client offers (seen by the server's GetConfigForClient)")
	var hello *tls.ClientHelloInfo
	srv := &tls.Config{Certificates: []tls.Certificate{ecCert}, GetConfigForClient: func(chi *tls.ClientHelloInfo) (*tls.Config, error) {
		hello = chi
		return nil, nil
	}}
	show("default client, default server:", handshake(srv, &tls.Config{RootCAs: ecPool, ServerName: "localhost"}))
	var versions, suites []string
	for _, v := range hello.SupportedVersions {
		versions = append(versions, tls.VersionName(v))
	}
	for _, s := range hello.CipherSuites {
		suites = append(suites, tls.CipherSuiteName(s))
	}
	fmt.Println("offered versions:", versions)
	fmt.Println("offered key exchanges (SupportedCurves):", hello.SupportedCurves)
	fmt.Printf("offered cipher suites (%d): %v\n", len(suites), suites)

	fmt.Println("== 2. Minimum versions and legacy suites")
	show("client MaxVersion TLS 1.1 vs default server:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", MaxVersion: tls.VersionTLS11}))
	show("client TLS 1.0-1.1 only vs default server:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", MinVersion: tls.VersionTLS10, MaxVersion: tls.VersionTLS11}))
	show("same client vs server MinVersion TLS 1.0:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}, MinVersion: tls.VersionTLS10},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", MinVersion: tls.VersionTLS10, MaxVersion: tls.VersionTLS11}))
	show("client MinVersion TLS 1.0 (default server):", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", MinVersion: tls.VersionTLS10}))
	show("client MaxVersion TLS 1.2:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", MaxVersion: tls.VersionTLS12}))
	show("server MinVersion TLS 1.3, client max TLS 1.2:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}, MinVersion: tls.VersionTLS13},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", MaxVersion: tls.VersionTLS12}))
	show("RSA-key-exchange-only client, TLS 1.2:", handshake(&tls.Config{Certificates: []tls.Certificate{rsaCert}},
		&tls.Config{RootCAs: rsaPool, ServerName: "localhost", MaxVersion: tls.VersionTLS12,
			CipherSuites: []uint16{tls.TLS_RSA_WITH_AES_128_GCM_SHA256}}))

	fmt.Println("== 3. Config.CipherSuites does not apply to TLS 1.3")
	pinned := []uint16{tls.TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384}
	show("server CipherSuites=[ECDHE_ECDSA_AES_256_GCM]:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}, CipherSuites: pinned},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost"}))
	show("same server, client max TLS 1.2:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}, CipherSuites: pinned},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", MaxVersion: tls.VersionTLS12}))

	fmt.Println("== 4. CurvePreferences")
	show("client CurvePreferences=[X25519]:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", CurvePreferences: []tls.CurveID{tls.X25519}}))
	show("both sides CurvePreferences=[MLKEM1024]:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}, CurvePreferences: []tls.CurveID{tls.MLKEM1024}},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", CurvePreferences: []tls.CurveID{tls.MLKEM1024}}))
	show("client [MLKEM1024], default server:", handshake(&tls.Config{Certificates: []tls.Certificate{ecCert}},
		&tls.Config{RootCAs: ecPool, ServerName: "localhost", CurvePreferences: []tls.CurveID{tls.MLKEM1024}}))

	fmt.Println("== 5. Session resumption")
	srvCfg := &tls.Config{Certificates: []tls.Certificate{ecCert}}
	plain := &tls.Config{RootCAs: ecPool, ServerName: "localhost"}
	cached := &tls.Config{RootCAs: ecPool, ServerName: "localhost", ClientSessionCache: tls.NewLRUClientSessionCache(0)}
	for _, c := range []struct {
		name string
		cfg  *tls.Config
	}{{"no ClientSessionCache", plain}, {"with ClientSessionCache", cached}} {
		ln, _ := tls.Listen("tcp", "127.0.0.1:0", srvCfg)
		go func() {
			for {
				conn, err := ln.Accept()
				if err != nil {
					return
				}
				go func() {
					conn.(*tls.Conn).Handshake()
					buf := make([]byte, 1)
					conn.Read(buf) // keep reading so the client receives the session ticket
					conn.Close()
				}()
			}
		}()
		var resumed []bool
		for range 2 {
			conn, err := tls.Dial("tcp", ln.Addr().String(), c.cfg)
			if err != nil {
				panic(err)
			}
			conn.Write([]byte{1})
			conn.Read(make([]byte, 1)) // reads the NewSessionTicket message, then EOF
			resumed = append(resumed, conn.ConnectionState().DidResume)
			conn.Close()
		}
		ln.Close()
		fmt.Printf("%-24s DidResume on connections 1 and 2: %v\n", c.name+":", resumed)
	}
}
