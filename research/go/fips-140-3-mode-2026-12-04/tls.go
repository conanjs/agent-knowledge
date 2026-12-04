package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"fmt"
	"math/big"
	"time"
)

func cert() (tls.Certificate, *x509.CertPool) {
	k, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	t := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "localhost"},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour),
		DNSNames: []string{"localhost"}, IsCA: true, BasicConstraintsValid: true,
		KeyUsage: x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}}
	der, err := x509.CreateCertificate(rand.Reader, t, t, &k.PublicKey, k)
	if err != nil {
		panic(err)
	}
	c, _ := x509.ParseCertificate(der)
	pool := x509.NewCertPool()
	pool.AddCert(c)
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: k}, pool
}

func handshake(name string, srvCfg, cliCfg *tls.Config) {
	defer func() {
		if r := recover(); r != nil {
			fmt.Printf("  tls %-40s PANIC %v\n", name, r)
		}
	}()
	ln, err := tls.Listen("tcp", "127.0.0.1:0", srvCfg)
	if err != nil {
		fmt.Printf("  tls %-40s listen error %v\n", name, err)
		return
	}
	defer ln.Close()
	srvErr := make(chan error, 1)
	go func() {
		c, err := ln.Accept()
		if err != nil {
			srvErr <- err
			return
		}
		defer c.Close()
		srvErr <- c.(*tls.Conn).Handshake()
	}()
	c, err := tls.Dial("tcp", ln.Addr().String(), cliCfg)
	if err != nil {
		fmt.Printf("  tls %-40s client ERROR %v | server: %v\n", name, err, <-srvErr)
		return
	}
	st := c.ConnectionState()
	c.Close()
	fmt.Printf("  tls %-40s ok version=%s suite=%s curve=%v | server: %v\n", name,
		tls.VersionName(st.Version), tls.CipherSuiteName(st.CipherSuite), st.CurveID, <-srvErr)
}

func tlsCases() {
	crt, pool := cert()
	srv := func() *tls.Config { return &tls.Config{Certificates: []tls.Certificate{crt}} }
	cli := func() *tls.Config { return &tls.Config{RootCAs: pool, ServerName: "localhost"} }
	handshake("defaults", srv(), cli())
	c := cli()
	c.MaxVersion = tls.VersionTLS12
	c.CipherSuites = []uint16{tls.TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256}
	handshake("TLS 1.2, client offers only ChaCha20", srv(), c)
	c = cli()
	c.MaxVersion = tls.VersionTLS12
	c.CipherSuites = []uint16{tls.TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256}
	handshake("TLS 1.2, client offers only AES-128-GCM", srv(), c)
	c = cli()
	c.CurvePreferences = []tls.CurveID{tls.X25519}
	handshake("TLS 1.3, client offers only X25519", srv(), c)
	c = cli()
	c.CurvePreferences = []tls.CurveID{tls.X25519MLKEM768}
	handshake("TLS 1.3, client offers only X25519MLKEM768", srv(), c)
	c = cli()
	c.CurvePreferences = []tls.CurveID{tls.CurveP256}
	handshake("TLS 1.3, client offers only P-256", srv(), c)
}
