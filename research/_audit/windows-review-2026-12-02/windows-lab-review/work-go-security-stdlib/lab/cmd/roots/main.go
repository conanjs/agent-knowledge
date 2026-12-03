package main

import (
	"crypto/x509"
	_ "embed"
	"encoding/pem"
	"fmt"
)

//go:embed isrg.pem
var isrg []byte

func main() {
	pool, err := x509.SystemCertPool()
	n := -1
	if pool != nil {
		n = len(pool.Subjects()) //nolint
	}
	fmt.Println("SystemCertPool certs:", n, "err:", err)
	b, _ := pem.Decode(isrg)
	c, _ := x509.ParseCertificate(b.Bytes)
	_, err = c.Verify(x509.VerifyOptions{})
	fmt.Println("verify ISRG Root X1 with default roots:", err)
}
