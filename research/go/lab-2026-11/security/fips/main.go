// What GODEBUG=fips140=on and fips140=only change, in Go 1.27.4.
package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/elliptic"
	"crypto/fips140"
	"crypto/hkdf"
	"crypto/md5"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"fmt"
	"math/big"
	"net"
	"os"
	"time"
)

func try(label string, f func() error) {
	defer func() {
		if r := recover(); r != nil {
			fmt.Printf("%-40s PANIC: %v\n", label, r)
		}
	}()
	if err := f(); err != nil {
		fmt.Printf("%-40s error: %v\n", label, err)
		return
	}
	fmt.Printf("%-40s ok\n", label)
}

func main() {
	fmt.Printf("GODEBUG=%q fips140.Enabled()=%v fips140.Version()=%q\n", os.Getenv("GODEBUG"), fips140.Enabled(), fips140.Version())
	key := make([]byte, 32)
	rand.Read(key)
	block, _ := aes.NewCipher(key)

	try("md5.Sum", func() error { md5.Sum([]byte("x")); return nil })
	try("sha1.Sum", func() error { sha1.Sum([]byte("x")); return nil })
	try("sha256.Sum256", func() error { sha256.Sum256([]byte("x")); return nil })
	try("cipher.NewGCM + Seal with own nonce", func() error {
		g, err := cipher.NewGCM(block)
		if err != nil {
			return err
		}
		g.Seal(nil, make([]byte, 12), []byte("m"), nil)
		return nil
	})
	try("cipher.NewGCMWithRandomNonce + Seal", func() error {
		g, err := cipher.NewGCMWithRandomNonce(block)
		if err != nil {
			return err
		}
		g.Seal(nil, nil, []byte("m"), nil)
		return nil
	})
	try("rsa.GenerateKey 1024 bits", func() error { _, err := rsa.GenerateKey(rand.Reader, 1024); return err })
	try("rsa.GenerateKey 2048 bits", func() error { _, err := rsa.GenerateKey(rand.Reader, 2048); return err })
	try("ed25519 GenerateKey + Sign", func() error {
		_, priv, err := ed25519.GenerateKey(nil)
		if err != nil {
			return err
		}
		ed25519.Sign(priv, []byte("m"))
		return nil
	})
	try("ecdh.X25519 GenerateKey", func() error { _, err := ecdh.X25519().GenerateKey(rand.Reader); return err })
	try("ecdh.P256 GenerateKey", func() error { _, err := ecdh.P256().GenerateKey(rand.Reader); return err })
	try("pbkdf2.Key, 8-byte salt", func() error {
		_, err := pbkdf2.Key(sha256.New, "pw", make([]byte, 8), 600000, 32)
		return err
	})
	try("pbkdf2.Key, 16-byte salt", func() error {
		_, err := pbkdf2.Key(sha256.New, "pw", make([]byte, 16), 600000, 32)
		return err
	})
	try("hkdf.Key, SHA-256, 32 bytes", func() error {
		_, err := hkdf.Key(sha256.New, key, nil, "ctx", 32)
		return err
	})

	// TLS: what a default client offers and what is negotiated in this mode.
	ecKey, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tmpl := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "lab"},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour),
		IPAddresses: []net.IP{net.IPv4(127, 0, 0, 1)}, BasicConstraintsValid: true, IsCA: true,
		KeyUsage: x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}}
	der, _ := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &ecKey.PublicKey, ecKey)
	leaf, _ := x509.ParseCertificate(der)
	pool := x509.NewCertPool()
	pool.AddCert(leaf)
	var hello *tls.ClientHelloInfo
	ln, _ := tls.Listen("tcp", "127.0.0.1:0", &tls.Config{
		Certificates: []tls.Certificate{{Certificate: [][]byte{der}, PrivateKey: ecKey}},
		GetConfigForClient: func(chi *tls.ClientHelloInfo) (*tls.Config, error) { hello = chi; return nil, nil },
	})
	go func() {
		c, err := ln.Accept()
		if err == nil {
			c.(*tls.Conn).Handshake()
			c.Close()
		}
	}()
	conn, err := tls.Dial("tcp", ln.Addr().String(), &tls.Config{RootCAs: pool})
	if err != nil {
		fmt.Println("TLS dial error:", err)
		return
	}
	cs := conn.ConnectionState()
	conn.Close()
	var suites []string
	for _, s := range hello.CipherSuites {
		suites = append(suites, tls.CipherSuiteName(s))
	}
	fmt.Println("TLS client offers key exchanges:", hello.SupportedCurves)
	fmt.Printf("TLS client offers %d cipher suites: %v\n", len(suites), suites)
	fmt.Printf("TLS negotiated: %s, %s, %v\n", tls.VersionName(cs.Version), tls.CipherSuiteName(cs.CipherSuite), cs.CurveID)
}
