// Certificate verification failures and their right fix, in Go 1.27.4.
package main

import (
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
)

func get(label string, c *http.Client, url string) {
	resp, err := c.Get(url)
	if err != nil {
		fmt.Printf("%-44s error: %v\n", label, err)
		return
	}
	b, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	fmt.Printf("%-44s %s %q\n", label, resp.Status, b)
}

func main() {
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, "ok")
	}))
	srv.Config.ErrorLog = log.New(os.Stdout, "[server log] ", 0)
	srv.StartTLS()
	defer srv.Close()
	fmt.Println("server URL host is 127.0.0.1; its certificate names:", srv.Certificate().DNSNames, srv.Certificate().IPAddresses)

	// 1. A default client does not trust a self-signed (or private-CA) certificate.
	get("http.DefaultClient:", http.DefaultClient, srv.URL)

	// 2. The fix: trust that one certificate (or your private CA) through RootCAs.
	pool := x509.NewCertPool()
	pool.AddCert(srv.Certificate())
	trusting := &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{RootCAs: pool}}}
	get("RootCAs = pool with the server's CA:", trusting, srv.URL)

	// 3. RootCAs still checks the name: the certificate is not valid for another host name.
	wrongName := &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{RootCAs: pool, ServerName: "api.internal.test"}}}
	get("same pool, ServerName api.internal.test:", wrongName, srv.URL)

	// 4. InsecureSkipVerify accepts that wrong name too: it skips the chain AND the name check.
	insecure := &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true, ServerName: "api.internal.test"}}}
	get("InsecureSkipVerify, ServerName wrong:", insecure, srv.URL)

	// 5. What a default client sees when the system has no CA bundle at all.
	sys, err := x509.SystemCertPool()
	fmt.Printf("x509.SystemCertPool(): %d certificates, err=%v\n", len(sys.Subjects()), err)
}
