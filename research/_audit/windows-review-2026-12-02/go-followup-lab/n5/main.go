package main

import (
	"crypto/x509"
	"fmt"
)

func main() {
	p, err := x509.SystemCertPool()
	if err != nil {
		fmt.Println("SystemCertPool error:", err)
		return
	}
	fmt.Println("SystemCertPool certs:", len(p.Subjects()))
}
