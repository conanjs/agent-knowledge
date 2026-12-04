// GB-O3: a Transport built from scratch against a clone of http.DefaultTransport.
// Run with HTTP_PROXY pointing at a local fake proxy; the target host does not resolve (no network).
package main

import (
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"time"
)

func describe(name string, t *http.Transport) {
	fmt.Printf("%-22s Proxy set=%-5v DialContext set=%-5v MaxIdleConns=%-3d MaxIdleConnsPerHost=%d IdleConnTimeout=%-4v TLSHandshakeTimeout=%-4v ExpectContinueTimeout=%-3v ForceAttemptHTTP2=%v\n",
		name, t.Proxy != nil, t.DialContext != nil, t.MaxIdleConns, t.MaxIdleConnsPerHost,
		t.IdleConnTimeout, t.TLSHandshakeTimeout, t.ExpectContinueTimeout, t.ForceAttemptHTTP2)
}

func main() {
	// A fake proxy on the address that HTTP_PROXY names: it answers every proxied request itself.
	ln, err := net.Listen("tcp", "127.0.0.1:18080")
	if err != nil {
		panic(err)
	}
	go http.Serve(ln, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "answered by the proxy for %s", r.URL)
	}))
	fmt.Println("HTTP_PROXY =", os.Getenv("HTTP_PROXY"))
	fmt.Printf("DefaultMaxIdleConnsPerHost = %d\n", http.DefaultMaxIdleConnsPerHost)

	zero := &http.Transport{}
	clone := http.DefaultTransport.(*http.Transport).Clone()
	describe("&http.Transport{}", zero)
	describe("DefaultTransport.Clone", clone)

	for _, c := range []struct {
		name string
		t    *http.Transport
	}{{"&http.Transport{}", zero}, {"DefaultTransport.Clone", clone}} {
		client := &http.Client{Transport: c.t, Timeout: 2 * time.Second}
		resp, err := client.Get("http://inventory.internal/items")
		if err != nil {
			fmt.Printf("%-22s GET error: %v\n", c.name, err)
			continue
		}
		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		fmt.Printf("%-22s GET %d %q\n", c.name, resp.StatusCode, b)
	}
}
