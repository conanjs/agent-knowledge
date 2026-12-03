package main

import (
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"os"
	"path/filepath"
)

// rootsLab loads the CA and server certificate written by "gen" and shows
// which root set a client uses on this platform.
func rootsLab(dir string) {
	caPEM, err := os.ReadFile(filepath.Join(dir, "ca.pem"))
	check(err)
	cert, err := tls.LoadX509KeyPair(filepath.Join(dir, "server.pem"), filepath.Join(dir, "server-key.pem"))
	check(err)

	sys, err := x509.SystemCertPool()
	n := -1
	if sys != nil {
		n = len(sys.Subjects()) //lint:ignore SA1019 the count is what this lab reports
	}
	fmt.Printf("SystemCertPool: err=%v len(Subjects())=%d\n", err, n)

	srv := &tls.Config{Certificates: []tls.Certificate{cert}}

	cl, sv := handshake(srv, &tls.Config{ServerName: "localhost"})
	report("A RootCAs nil (host roots)", cl, sv)

	sysPlus, err := x509.SystemCertPool()
	check(err)
	ok := sysPlus.AppendCertsFromPEM(caPEM)
	fmt.Printf("\nSystemCertPool + AppendCertsFromPEM(ca.pem): appended=%v len(Subjects())=%d\n", ok, len(sysPlus.Subjects()))
	cl, sv = handshake(srv, &tls.Config{ServerName: "localhost", RootCAs: sysPlus})
	report("B RootCAs = SystemCertPool + lab CA", cl, sv)

	own := x509.NewCertPool()
	own.AppendCertsFromPEM(caPEM)
	cl, sv = handshake(srv, &tls.Config{ServerName: "localhost", RootCAs: own})
	report("C RootCAs = NewCertPool with the lab CA only", cl, sv)
}
