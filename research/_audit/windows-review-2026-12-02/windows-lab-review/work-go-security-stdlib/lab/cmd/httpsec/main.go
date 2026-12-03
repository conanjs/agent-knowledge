package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
)

func bodyLimits() {
	fmt.Println("== GB-X7 body limits")
	mux := http.NewServeMux()
	mux.HandleFunc("POST /max", func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 1024)
		var v map[string]any
		if err := json.NewDecoder(r.Body).Decode(&v); err != nil {
			var tooBig *http.MaxBytesError
			if errors.As(err, &tooBig) {
				fmt.Printf("   handler: %v Limit=%d\n", err, tooBig.Limit)
				http.Error(w, "request body too large", http.StatusRequestEntityTooLarge)
				return
			}
			http.Error(w, "bad request", 400)
			return
		}
		w.WriteHeader(200)
	})
	mux.HandleFunc("POST /maxignore", func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 1024)
		_, err := io.ReadAll(r.Body)
		fmt.Printf("   handler(ignores error): ReadAll err=%v, writes 200\n", err)
		w.WriteHeader(200)
	})
	mux.HandleFunc("POST /limit", func(w http.ResponseWriter, r *http.Request) {
		b, err := io.ReadAll(io.LimitReader(r.Body, 1024))
		var v map[string]any
		uerr := json.Unmarshal(b, &v)
		fmt.Printf("   handler: LimitReader got %d bytes err=%v; Unmarshal: %v\n", len(b), err, uerr)
		w.WriteHeader(200)
	})
	mux.HandleFunc("POST /form", func(w http.ResponseWriter, r *http.Request) {
		err := r.ParseForm()
		fmt.Printf("   handler: ParseForm err=%v len(f)=%d\n", err, len(r.PostFormValue("f")))
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()
	small := `{"a":"b"}`
	big := `{"a":"` + strings.Repeat("x", 4000) + `"}`
	for _, c := range []struct{ path, body string }{{"/max", small}, {"/max", big}, {"/maxignore", big}, {"/limit", big}} {
		resp, err := http.Post(srv.URL+c.path, "application/json", strings.NewReader(c.body))
		if err != nil {
			fmt.Println("   client err", err)
			continue
		}
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
		fmt.Printf("   %s body=%d -> %d Close=%v Connection=%q\n", c.path, len(c.body), resp.StatusCode, resp.Close, resp.Header.Get("Connection"))
	}
	for _, n := range []int{9 << 20, 10 << 20, 10_000_001, 11 << 20} {
		f := url.Values{"f": {strings.Repeat("y", n-2)}}.Encode()
		resp, err := http.Post(srv.URL+"/form", "application/x-www-form-urlencoded", strings.NewReader(f))
		if err == nil {
			resp.Body.Close()
		}
		fmt.Printf("   form body %d bytes\n", len(f))
	}
}

func csrf() {
	fmt.Println("== GB-X8 CrossOriginProtection")
	mux := http.NewServeMux()
	mux.HandleFunc("/transfer", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })
	mux.HandleFunc("POST /webhook", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })
	cop := http.NewCrossOriginProtection()
	if err := cop.AddTrustedOrigin("https://admin.example.com"); err != nil {
		fmt.Println("AddTrustedOrigin", err)
	}
	cop.AddInsecureBypassPattern("POST /webhook")
	h := cop.Handler(mux)
	cases := []struct {
		name, method, path string
		hdr                map[string]string
	}{
		{"same origin", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "same-origin", "Origin": "https://bank.example"}},
		{"cross-site form", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://evil.test"}},
		{"same-site subdomain", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "same-site", "Origin": "https://other.bank.example"}},
		{"user-initiated", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "none"}},
		{"old browser other Origin", "POST", "/transfer", map[string]string{"Origin": "https://evil.test"}},
		{"old browser same Origin", "POST", "/transfer", map[string]string{"Origin": "https://bank.example"}},
		{"no headers (curl)", "POST", "/transfer", nil},
		{"cross-site GET", "GET", "/transfer", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://evil.test"}},
		{"trusted origin", "POST", "/transfer", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://admin.example.com"}},
		{"bypass pattern", "POST", "/webhook", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://evil.test"}},
		{"cross-site PUT", "PUT", "/transfer", map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "https://evil.test"}},
	}
	for _, c := range cases {
		r := httptest.NewRequest(c.method, "https://bank.example"+c.path, nil)
		for k, v := range c.hdr {
			r.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		fmt.Printf("   %-26s %d %s\n", c.name, w.Code, strings.TrimSpace(w.Body.String()))
	}
}

func headers() {
	fmt.Println("== GB-X11 header limits")
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) }))
	defer srv.Close()
	send := func(name string, raw string) {
		c, err := net.Dial("tcp", srv.Listener.Addr().String())
		if err != nil {
			fmt.Println(err)
			return
		}
		defer c.Close()
		go func() { io.WriteString(c, raw) }()
		buf := make([]byte, 64)
		n, _ := io.ReadAtLeast(c, buf, 12)
		fmt.Printf("   %-40s -> %s\n", name, strings.SplitN(string(buf[:n]), "\r\n", 2)[0])
	}
	big := func(n int) string {
		return "GET / HTTP/1.1\r\nHost: x\r\nX-Big: " + strings.Repeat("a", n) + "\r\n\r\n"
	}
	lines := func(n int) string {
		var b strings.Builder
		b.WriteString("GET / HTTP/1.1\r\nHost: x\r\n")
		for i := range n {
			fmt.Fprintf(&b, "X-H%d: v\r\n", i)
		}
		b.WriteString("\r\n")
		return b.String()
	}
	same := func(n int) string {
		var b strings.Builder
		b.WriteString("GET / HTTP/1.1\r\nHost: x\r\n")
		for range n {
			b.WriteString("X-Same: v\r\n")
		}
		b.WriteString("\r\n")
		return b.String()
	}
	send("900 KB header", big(900_000))
	send("1,048,576 B header value", big(1<<20))
	send("1,052,000 B header value", big(1_052_000))
	send("1.2 MB header", big(1_200_000))
	for _, n := range []int{498, 499, 500, 501} {
		send(fmt.Sprintf("Host + %d distinct header lines", n), lines(n))
	}
	send("Host + 501 lines same name", same(501))
	send("Host + 1 line with 600 comma values", "GET / HTTP/1.1\r\nHost: x\r\nX-C: "+strings.Repeat("v,", 599)+"v\r\n\r\n")
}

func main() {
	bodyLimits()
	csrf()
	headers()
}
