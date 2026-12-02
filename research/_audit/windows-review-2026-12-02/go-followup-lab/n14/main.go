package main

import (
	"crypto/tls"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
)

// N14: pure ML-KEM-1024 (tls.MLKEM1024, Go 1.27) is opt-in on both sides.
func try(label string, serverCurves, clientCurves []tls.CurveID) {
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "%v", r.TLS.CurveID)
	}))
	srv.Config.ErrorLog = log.New(io.Discard, "", 0)
	srv.TLS = &tls.Config{CurvePreferences: serverCurves}
	srv.StartTLS()
	defer srv.Close()
	c := srv.Client()
	tr := c.Transport.(*http.Transport)
	tr.TLSClientConfig.CurvePreferences = clientCurves
	resp, err := c.Get(srv.URL)
	if err != nil {
		fmt.Printf("%-42s error: %v\n", label, err)
		return
	}
	b, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	fmt.Printf("%-42s %s, curve %s\n", label, tlsVersion(resp.TLS.Version), b)
}

func tlsVersion(v uint16) string { return tls.VersionName(v) }

func main() {
	fmt.Println("MLKEM1024 =", uint16(tls.MLKEM1024))
	try("default server, default client", nil, nil)
	try("default server, client [MLKEM1024]", nil, []tls.CurveID{tls.MLKEM1024})
	try("server [MLKEM1024 X25519], client [MLKEM1024]", []tls.CurveID{tls.MLKEM1024, tls.X25519}, []tls.CurveID{tls.MLKEM1024})
	try("server [MLKEM1024], default client", []tls.CurveID{tls.MLKEM1024}, nil)
}
