package main

import (
	"bytes"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"io"
	"net"
	"time"
)

type side struct {
	handshakeErr, ioErr error
	state               tls.ConnectionState
}

// handshake runs one TLS server and one client over loopback TCP. After the
// handshake the client sends "ping" and the server answers "pong", so errors
// that TLS 1.3 reports after the client's handshake (client certificates) show.
func handshake(srvCfg, cliCfg *tls.Config) (cli, srv side) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	check(err)
	defer ln.Close()
	done := make(chan side, 1)
	go func() {
		var s side
		c, err := ln.Accept()
		if err != nil {
			s.handshakeErr = err
			done <- s
			return
		}
		c.SetDeadline(time.Now().Add(10 * time.Second))
		tc := tls.Server(c, srvCfg)
		s.handshakeErr = tc.Handshake()
		if s.handshakeErr == nil {
			buf := make([]byte, 4)
			if _, s.ioErr = io.ReadFull(tc, buf); s.ioErr == nil {
				_, s.ioErr = tc.Write([]byte("pong"))
			}
		}
		s.state = tc.ConnectionState()
		tc.Close()
		done <- s
	}()
	c, err := net.Dial("tcp", ln.Addr().String())
	check(err)
	c.SetDeadline(time.Now().Add(10 * time.Second))
	tc := tls.Client(c, cliCfg)
	cli.handshakeErr = tc.Handshake()
	if cli.handshakeErr == nil {
		if _, cli.ioErr = tc.Write([]byte("ping")); cli.ioErr == nil {
			buf := make([]byte, 4)
			_, cli.ioErr = io.ReadFull(tc, buf)
		}
	}
	cli.state = tc.ConnectionState()
	tc.Close()
	srv = <-done
	return cli, srv
}

func errText(err error) string {
	if err == nil {
		return "ok"
	}
	return err.Error()
}

func report(name string, cli, srv side) {
	fmt.Printf("\n[%s]\n", name)
	fmt.Printf("  client: handshake=%s; after handshake=%s\n", errText(cli.handshakeErr), errText(cli.ioErr))
	fmt.Printf("  server: handshake=%s; after handshake=%s\n", errText(srv.handshakeErr), errText(srv.ioErr))
	if cli.handshakeErr == nil && srv.handshakeErr == nil {
		st := cli.state
		fmt.Printf("  state: version=%s suite=%s curve=%s (0x%04x) helloRetryRequest=%v verifiedChains=%d\n",
			tls.VersionName(st.Version), tls.CipherSuiteName(st.CipherSuite), st.CurveID, uint16(st.CurveID),
			st.HelloRetryRequest, len(st.VerifiedChains))
		peer := "none"
		if len(srv.state.PeerCertificates) > 0 {
			peer = srv.state.PeerCertificates[0].Subject.CommonName
		}
		fmt.Printf("  server sees client certificate: %s; server LocalCertificate entries: %d\n",
			peer, len(srv.state.LocalCertificate))
	}
}

// verifyAgainst re-does chain and host-name verification inside
// VerifyConnection, the pattern crypto/tls documents for InsecureSkipVerify.
func verifyAgainst(roots *x509.CertPool, name string) func(tls.ConnectionState) error {
	return func(cs tls.ConnectionState) error {
		opts := x509.VerifyOptions{Roots: roots, DNSName: name, Intermediates: x509.NewCertPool()}
		for _, c := range cs.PeerCertificates[1:] {
			opts.Intermediates.AddCert(c)
		}
		_, err := cs.PeerCertificates[0].Verify(opts)
		return err
	}
}

// pinSPKI accepts only a leaf whose public key hashes to pin. It runs after
// normal verification, which stays on.
func pinSPKI(pin [32]byte) func(tls.ConnectionState) error {
	return func(cs tls.ConnectionState) error {
		got := sha256.Sum256(cs.PeerCertificates[0].RawSubjectPublicKeyInfo)
		if !bytes.Equal(got[:], pin[:]) {
			return errors.New("public key pin mismatch")
		}
		return nil
	}
}

func tlsLab() {
	lab := newPKI("cryptolab test root CA")
	evil := newPKI("attacker root CA")

	srv := func() *tls.Config { return &tls.Config{Certificates: []tls.Certificate{lab.server}} }
	evilSrv := func() *tls.Config { return &tls.Config{Certificates: []tls.Certificate{evil.server}} }
	cli := func() *tls.Config { return &tls.Config{RootCAs: lab.pool(), ServerName: "localhost"} }
	with := func(c *tls.Config, f func(*tls.Config)) *tls.Config { f(c); return c }

	labPin := sha256.Sum256(lab.server.Leaf.RawSubjectPublicKeyInfo)

	cases := []struct {
		name     string
		srv, cli *tls.Config
	}{
		{"1 default server; client trusts the lab CA, ServerName localhost", srv(), cli()},
		{"2 client RootCAs nil (host roots)", srv(), &tls.Config{ServerName: "localhost"}},
		{"3 client trusts the lab CA, ServerName wrong.example.test", srv(),
			with(cli(), func(c *tls.Config) { c.ServerName = "wrong.example.test" })},
		{"4 client InsecureSkipVerify, ServerName wrong.example.test", srv(),
			&tls.Config{InsecureSkipVerify: true, ServerName: "wrong.example.test"}},
		{"5 attacker's certificate; client trusts the lab CA", evilSrv(), cli()},
		{"6 attacker's certificate; client InsecureSkipVerify", evilSrv(),
			&tls.Config{InsecureSkipVerify: true, ServerName: "localhost"}},
		{"7 attacker's certificate; InsecureSkipVerify + VerifyConnection re-verifying against the lab CA", evilSrv(),
			&tls.Config{InsecureSkipVerify: true, VerifyConnection: verifyAgainst(lab.pool(), "localhost")}},
		{"8 lab certificate; InsecureSkipVerify + VerifyConnection re-verifying against the lab CA", srv(),
			&tls.Config{InsecureSkipVerify: true, VerifyConnection: verifyAgainst(lab.pool(), "localhost")}},
		{"9 normal verification + VerifyConnection public-key pin, right pin", srv(),
			with(cli(), func(c *tls.Config) { c.VerifyConnection = pinSPKI(labPin) })},
		{"10 normal verification + VerifyConnection public-key pin, wrong pin", srv(),
			with(cli(), func(c *tls.Config) { c.VerifyConnection = pinSPKI([32]byte{1}) })},
		{"11 server MinVersion TLS 1.3; client MaxVersion TLS 1.2", with(srv(), func(c *tls.Config) { c.MinVersion = tls.VersionTLS13 }),
			with(cli(), func(c *tls.Config) { c.MaxVersion = tls.VersionTLS12 })},
		{"12 server MinVersion TLS 1.3; default client", with(srv(), func(c *tls.Config) { c.MinVersion = tls.VersionTLS13 }), cli()},
		{"13 default server; client MaxVersion TLS 1.2", srv(),
			with(cli(), func(c *tls.Config) { c.MaxVersion = tls.VersionTLS12 })},
		{"14 default server; client TLS 1.0 to 1.1 only", srv(),
			with(cli(), func(c *tls.Config) { c.MinVersion = tls.VersionTLS10; c.MaxVersion = tls.VersionTLS11 })},
		{"15 client CurvePreferences [X25519]", srv(),
			with(cli(), func(c *tls.Config) { c.CurvePreferences = []tls.CurveID{tls.X25519} })},
		{"16 both CurvePreferences [X25519MLKEM768 X25519]",
			with(srv(), func(c *tls.Config) { c.CurvePreferences = []tls.CurveID{tls.X25519MLKEM768, tls.X25519} }),
			with(cli(), func(c *tls.Config) { c.CurvePreferences = []tls.CurveID{tls.X25519MLKEM768, tls.X25519} })},
		{"17 client CurvePreferences [SecP256r1MLKEM768]", srv(),
			with(cli(), func(c *tls.Config) { c.CurvePreferences = []tls.CurveID{tls.SecP256r1MLKEM768} })},
		{"18 server requires a client certificate; client sends none",
			with(srv(), func(c *tls.Config) { c.ClientAuth = tls.RequireAndVerifyClientCert; c.ClientCAs = lab.pool() }), cli()},
		{"19 server requires a client certificate; client sends client-1 from the lab CA",
			with(srv(), func(c *tls.Config) { c.ClientAuth = tls.RequireAndVerifyClientCert; c.ClientCAs = lab.pool() }),
			with(cli(), func(c *tls.Config) { c.Certificates = []tls.Certificate{lab.client} })},
		{"20 server requires a client certificate; client sends one from the attacker CA",
			with(srv(), func(c *tls.Config) { c.ClientAuth = tls.RequireAndVerifyClientCert; c.ClientCAs = lab.pool() }),
			with(cli(), func(c *tls.Config) { c.Certificates = []tls.Certificate{evil.client} })},
		{"21 server requires a client certificate; GetClientCertificate forces the attacker CA's certificate",
			with(srv(), func(c *tls.Config) { c.ClientAuth = tls.RequireAndVerifyClientCert; c.ClientCAs = lab.pool() }),
			with(cli(), func(c *tls.Config) {
				c.GetClientCertificate = func(*tls.CertificateRequestInfo) (*tls.Certificate, error) { return &evil.client, nil }
			})},
	}
	for _, c := range cases {
		cl, sv := handshake(c.srv, c.cli)
		report(c.name, cl, sv)
	}
}
