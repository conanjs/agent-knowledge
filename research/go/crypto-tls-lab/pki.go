package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"time"
)

// pki is a private CA with one server and one client certificate.
type pki struct {
	caDER     []byte
	ca        *x509.Certificate
	caKey     *ecdsa.PrivateKey
	server    tls.Certificate
	client    tls.Certificate
	serverDER []byte
	serverKey *ecdsa.PrivateKey
}

func newPKI(caName string) *pki {
	p := &pki{}
	var err error
	p.caKey, err = ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	check(err)
	caTmpl := &x509.Certificate{ // SerialNumber nil: generated since Go 1.24
		Subject:               pkix.Name{CommonName: caName},
		NotBefore:             time.Now().Add(-time.Hour),
		NotAfter:              time.Now().Add(24 * time.Hour),
		IsCA:                  true,
		BasicConstraintsValid: true,
		KeyUsage:              x509.KeyUsageCertSign | x509.KeyUsageCRLSign,
	}
	p.caDER, err = x509.CreateCertificate(rand.Reader, caTmpl, caTmpl, &p.caKey.PublicKey, p.caKey)
	check(err)
	p.ca, err = x509.ParseCertificate(p.caDER)
	check(err)

	issue := func(cn string, eku x509.ExtKeyUsage, dns []string, ips []net.IP) ([]byte, *ecdsa.PrivateKey) {
		k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
		check(err)
		tmpl := &x509.Certificate{
			Subject:     pkix.Name{CommonName: cn},
			NotBefore:   time.Now().Add(-time.Hour),
			NotAfter:    time.Now().Add(24 * time.Hour),
			KeyUsage:    x509.KeyUsageDigitalSignature,
			ExtKeyUsage: []x509.ExtKeyUsage{eku},
			DNSNames:    dns,
			IPAddresses: ips,
		}
		der, err := x509.CreateCertificate(rand.Reader, tmpl, p.ca, &k.PublicKey, p.caKey)
		check(err)
		return der, k
	}
	p.serverDER, p.serverKey = issue("localhost", x509.ExtKeyUsageServerAuth,
		[]string{"localhost"}, []net.IP{net.IPv4(127, 0, 0, 1)})
	leaf, err := x509.ParseCertificate(p.serverDER)
	check(err)
	p.server = tls.Certificate{Certificate: [][]byte{p.serverDER}, PrivateKey: p.serverKey, Leaf: leaf}
	cDER, cKey := issue("client-1", x509.ExtKeyUsageClientAuth, nil, nil)
	p.client = tls.Certificate{Certificate: [][]byte{cDER}, PrivateKey: cKey}
	return p
}

func (p *pki) pool() *x509.CertPool {
	pool := x509.NewCertPool()
	pool.AddCert(p.ca)
	return pool
}

func pemBytes(typ string, der []byte) []byte {
	return pem.EncodeToMemory(&pem.Block{Type: typ, Bytes: der})
}

// genLab writes ca.pem, server.pem and server-key.pem to dir.
func genLab(dir string) {
	p := newPKI("cryptolab test root CA")
	keyDER, err := x509.MarshalPKCS8PrivateKey(p.serverKey)
	check(err)
	check(os.MkdirAll(dir, 0o755))
	check(os.WriteFile(filepath.Join(dir, "ca.pem"), pemBytes("CERTIFICATE", p.caDER), 0o644))
	check(os.WriteFile(filepath.Join(dir, "server.pem"), pemBytes("CERTIFICATE", p.serverDER), 0o644))
	check(os.WriteFile(filepath.Join(dir, "server-key.pem"), pemBytes("PRIVATE KEY", keyDER), 0o600))
	fmt.Println("wrote ca.pem, server.pem, server-key.pem")
}
