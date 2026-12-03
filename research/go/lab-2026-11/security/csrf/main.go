// CSRF protection with http.CrossOriginProtection (Go 1.25+), run in Go 1.27.4.
package main

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/transfer", func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "transfer done") })
	mux.HandleFunc("POST /webhook", func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "webhook accepted") })

	cop := http.NewCrossOriginProtection()
	if err := cop.AddTrustedOrigin("https://app.example"); err != nil {
		panic(err)
	}
	cop.AddInsecureBypassPattern("POST /webhook")
	srv := httptest.NewServer(cop.Handler(mux))
	defer srv.Close()

	cases := []struct {
		name, method, path string
		headers            map[string]string
	}{
		{"browser, same origin", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "same-origin"}},
		{"browser, cross-site form post", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://evil.example"}},
		{"browser, same-site (sibling subdomain)", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "same-site", "Origin": "https://evil.bank.example"}},
		{"browser, user-initiated (none)", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "none"}},
		{"old browser, Origin host differs", "POST", "/transfer", map[string]string{"Origin": "https://evil.example"}},
		{"old browser, Origin host matches", "POST", "/transfer", map[string]string{"Origin": "http://" + strings.TrimPrefix(srv.URL, "http://")}},
		{"no Sec-Fetch-Site, no Origin (curl)", "POST", "/transfer", nil},
		{"cross-site GET (safe method)", "GET", "/transfer", map[string]string{"Sec-Fetch-Site": "cross-site"}},
		{"cross-site, trusted origin", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://app.example"}},
		{"cross-site, bypass pattern", "POST", "/webhook", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://partner.example"}},
		{"cross-site PUT", "PUT", "/transfer", map[string]string{"Sec-Fetch-Site": "cross-site"}},
	}
	for _, c := range cases {
		req, _ := http.NewRequest(c.method, srv.URL+c.path, strings.NewReader("amount=100"))
		for k, v := range c.headers {
			req.Header.Set(k, v)
		}
		checkErr := cop.Check(req)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			panic(err)
		}
		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		fmt.Printf("%-40s %-6s %-10s -> %d %-20q Check: %v\n", c.name, c.method, c.path, resp.StatusCode, strings.TrimSpace(string(b)), checkErr)
	}
}
