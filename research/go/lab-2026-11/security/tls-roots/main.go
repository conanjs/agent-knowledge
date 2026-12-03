// Verify a public root CA certificate with the default (system) roots: with the image's
// CA bundle, without it, and without it but with the x509roots/fallback bundle linked in.
package main

import (
	"crypto/x509"
	"encoding/pem"
	"fmt"
	"os"
)

func main() {
	data, err := os.ReadFile(os.Args[1])
	if err != nil {
		panic(err)
	}
	block, _ := pem.Decode(data)
	cert, err := x509.ParseCertificate(block.Bytes)
	if err != nil {
		panic(err)
	}
	sys, err := x509.SystemCertPool()
	fmt.Printf("SystemCertPool: %d certificates, err=%v\n", len(sys.Subjects()), err)
	_, err = cert.Verify(x509.VerifyOptions{}) // Roots nil: use the system roots
	fmt.Printf("verify %q with default roots: err=%v\n", cert.Subject.CommonName, err)
}
