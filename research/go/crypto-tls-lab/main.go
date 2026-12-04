// Command cryptolab checks, for correctness only, how Go's standard crypto
// packages and crypto/tls behave. Each subcommand prints plain result lines.
//
//	cryptolab rand | aead | hmac | sign | kex | pbkdf2 | tls | gen <dir> | roots <dir>
package main

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
)

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: cryptolab rand|aead|hmac|sign|kex|pbkdf2|tls|gen <dir>|roots <dir>")
		os.Exit(2)
	}
	certFile := os.Getenv("SSL_CERT_FILE")
	if certFile != "" {
		certFile = "<pki>/" + filepath.Base(certFile) // keep local paths out of the output
	}
	fmt.Printf("# %s, %s/%s, GODEBUG=%q, SSL_CERT_FILE=%q\n",
		runtime.Version(), runtime.GOOS, runtime.GOARCH, os.Getenv("GODEBUG"), certFile)
	switch os.Args[1] {
	case "rand":
		randLab()
	case "aead":
		aeadLab()
	case "hmac":
		hmacLab()
	case "sign":
		signLab()
	case "kex":
		kexLab()
	case "pbkdf2":
		pbkdf2Lab()
	case "tls":
		tlsLab()
	case "gen":
		genLab(os.Args[2])
	case "roots":
		rootsLab(os.Args[2])
	default:
		fmt.Fprintln(os.Stderr, "unknown subcommand", os.Args[1])
		os.Exit(2)
	}
}

func check(err error) {
	if err != nil {
		panic(err)
	}
}
