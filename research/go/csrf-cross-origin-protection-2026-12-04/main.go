// csrflab sends requests through http.CrossOriginProtection and prints the
// status code of each case. Standard library only.
package main

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
)

type tc struct {
	name, method, target, host string
	hdr                        map[string]string
}

func ok(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "handler ran") }

func run(label string, h http.Handler, c tc) {
	req := httptest.NewRequest(c.method, c.target, nil)
	if c.host != "" {
		req.Host = c.host
	}
	keys := []string{}
	for k, v := range c.hdr {
		req.Header.Set(k, v)
		keys = append(keys, k+"="+v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	fmt.Printf("%-8s %-44s %-7s %-22s hdr=[%s] -> %d %q\n", label, c.name, c.method, c.target,
		strings.Join(keys, " "), rec.Code, strings.TrimSpace(rec.Body.String()))
}

func main() {
	// A: default protection, no options.
	a := http.NewCrossOriginProtection()
	ha := a.Handler(http.HandlerFunc(ok))
	cases := []tc{
		{"GET cross-site", "GET", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}},
		{"HEAD cross-site", "HEAD", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}},
		{"OPTIONS cross-site", "OPTIONS", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}},
		{"POST Sec-Fetch-Site same-origin", "POST", "/x", "", map[string]string{"Sec-Fetch-Site": "same-origin"}},
		{"POST Sec-Fetch-Site none", "POST", "/x", "", map[string]string{"Sec-Fetch-Site": "none"}},
		{"POST Sec-Fetch-Site same-site", "POST", "/x", "", map[string]string{"Sec-Fetch-Site": "same-site"}},
		{"POST Sec-Fetch-Site cross-site", "POST", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}},
		{"PUT Sec-Fetch-Site cross-site", "PUT", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}},
		{"DELETE Sec-Fetch-Site cross-site", "DELETE", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}},
		{"PATCH Sec-Fetch-Site cross-site", "PATCH", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}},
		{"POST same-origin SFS but foreign Origin", "POST", "/x", "", map[string]string{"Sec-Fetch-Site": "same-origin", "Origin": "https://evil.example"}},
		{"POST only Origin = Host", "POST", "/x", "app.example", map[string]string{"Origin": "https://app.example"}},
		{"POST only Origin = Host, http scheme", "POST", "/x", "app.example", map[string]string{"Origin": "http://app.example"}},
		{"POST only Origin, other host", "POST", "/x", "app.example", map[string]string{"Origin": "https://evil.example"}},
		{"POST only Origin, same host other port", "POST", "/x", "app.example", map[string]string{"Origin": "https://app.example:8443"}},
		{"POST only Origin: null", "POST", "/x", "app.example", map[string]string{"Origin": "null"}},
		{"POST neither header", "POST", "/x", "app.example", nil},
	}
	for _, c := range cases {
		run("default", ha, c)
	}

	// Check returns the error text; it never calls a deny handler.
	for _, c := range []tc{cases[6], cases[13], cases[3]} {
		req := httptest.NewRequest(c.method, c.target, nil)
		req.Host = "app.example"
		for k, v := range c.hdr {
			req.Header.Set(k, v)
		}
		fmt.Printf("Check    %-44s -> err=%v\n", c.name, a.Check(req))
	}

	// B: trusted origin.
	b := http.NewCrossOriginProtection()
	for _, o := range []string{"https://partner.example", "partner.example", "https://partner.example/", "https://partner.example/path", "https://partner.example:8443"} {
		fmt.Printf("AddTrustedOrigin(%q) -> err=%v\n", o, b.AddTrustedOrigin(o))
	}
	hb := b.Handler(http.HandlerFunc(ok))
	for _, c := range []tc{
		{"trusted Origin, SFS cross-site", "POST", "/x", "app.example", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://partner.example"}},
		{"trusted Origin with trailing slash", "POST", "/x", "app.example", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://partner.example/"}},
		{"trusted Origin, other scheme", "POST", "/x", "app.example", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "http://partner.example"}},
		{"trusted Origin with port", "POST", "/x", "app.example", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://partner.example:8443"}},
		{"trusted Origin, no SFS", "POST", "/x", "app.example", map[string]string{"Origin": "https://partner.example"}},
		{"untrusted Origin, SFS cross-site", "POST", "/x", "app.example", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://evil.example"}},
	} {
		run("trusted", hb, c)
	}

	// C: bypass patterns use ServeMux matching; redirects are not bypassed.
	cp := http.NewCrossOriginProtection()
	cp.AddInsecureBypassPattern("/webhook/")
	cp.AddInsecureBypassPattern("POST /hooks/{id}")
	cp.AddInsecureBypassPattern("api.example/callback")
	hc := cp.Handler(http.HandlerFunc(ok))
	xs := map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://evil.example"}
	for _, c := range []tc{
		{"bypass /webhook/ subtree", "POST", "/webhook/github", "app.example", xs},
		{"bypass /webhook/ exact", "POST", "/webhook/", "app.example", xs},
		{"/webhook (mux would redirect to /webhook/)", "POST", "/webhook", "app.example", xs},
		{"/webhook/./x (mux would clean+redirect)", "POST", "/webhook/./x", "app.example", xs},
		{"/a/../webhook/x (mux would clean+redirect)", "POST", "/a/../webhook/x", "app.example", xs},
		{"POST /hooks/{id} matches", "POST", "/hooks/42", "app.example", xs},
		{"PUT /hooks/42 (pattern is POST only)", "PUT", "/hooks/42", "app.example", xs},
		{"host pattern, right host", "POST", "/callback", "api.example", xs},
		{"host pattern, other host", "POST", "/callback", "app.example", xs},
		{"not a bypass path", "POST", "/other", "app.example", xs},
	} {
		run("bypass", hc, c)
	}
	func() {
		defer func() { fmt.Printf("AddInsecureBypassPattern(\"/webhook/\") again -> panic: %v\n", recover()) }()
		cp.AddInsecureBypassPattern("/webhook/")
	}()
	func() {
		defer func() { fmt.Printf("AddInsecureBypassPattern(\"/bad/{x\") -> panic: %v\n", recover()) }()
		cp.AddInsecureBypassPattern("/bad/{x")
	}()

	// D: deny handler.
	d := http.NewCrossOriginProtection()
	calls := 0
	d.SetDenyHandler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.WriteHeader(http.StatusTeapot)
		io.WriteString(w, "custom deny")
	}))
	hd := d.Handler(http.HandlerFunc(ok))
	run("deny", hd, tc{"cross-site POST with deny handler", "POST", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}})
	run("deny", hd, tc{"same-origin POST with deny handler", "POST", "/x", "", map[string]string{"Sec-Fetch-Site": "same-origin"}})
	r := httptest.NewRequest("POST", "/x", nil)
	r.Header.Set("Sec-Fetch-Site", "cross-site")
	fmt.Printf("deny     Check() on a cross-site POST -> err=%v; deny-handler calls so far=%d\n", d.Check(r), calls)
	d.SetDenyHandler(nil)
	run("deny", hd, tc{"after SetDenyHandler(nil)", "POST", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}})
	fmt.Printf("deny     total deny-handler calls=%d\n", calls)

	// E: zero value is usable.
	var z http.CrossOriginProtection
	run("zero", z.Handler(http.HandlerFunc(ok)), tc{"zero value, cross-site POST", "POST", "/x", "", map[string]string{"Sec-Fetch-Site": "cross-site"}})

	// F: a real Go client over loopback sends neither header.
	srv := httptest.NewServer(a.Handler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "SFS=%q Origin=%q", r.Header.Get("Sec-Fetch-Site"), r.Header.Get("Origin"))
	})))
	defer srv.Close()
	resp, err := http.Post(srv.URL+"/x", "text/plain", strings.NewReader("hi"))
	if err != nil {
		fmt.Println("client error:", err)
		return
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	fmt.Printf("client   Go http.Post over loopback -> %d %s\n", resp.StatusCode, body)
}
