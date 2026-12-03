// Request size limits in net/http (Go 1.27.4): MaxBytesReader, LimitReader, ParseForm's cap,
// MaxHeaderBytes and MaxHeaderValueCount.
package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
)

func decodeLimited(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<10) // 1 KiB
	var v map[string]any
	err := json.NewDecoder(r.Body).Decode(&v)
	if mbe, ok := errors.AsType[*http.MaxBytesError](err); ok {
		fmt.Printf("  handler: err=%q, *http.MaxBytesError Limit=%d\n", err, mbe.Limit)
		http.Error(w, "request body too large", http.StatusRequestEntityTooLarge)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	fmt.Fprintf(w, "decoded %d keys", len(v))
}

func readLimitReader(w http.ResponseWriter, r *http.Request) {
	b, err := io.ReadAll(io.LimitReader(r.Body, 1<<10))
	fmt.Printf("  handler: io.LimitReader gave %d bytes, err=%v\n", len(b), err)
	var v map[string]any
	err = json.Unmarshal(b, &v)
	fmt.Printf("  handler: json.Unmarshal of the cut body: err=%v\n", err)
}

func form(w http.ResponseWriter, r *http.Request) {
	err := r.ParseForm()
	fmt.Printf("  handler: ParseForm err=%v, len(PostForm[\"a\"][0])=%d\n", err, len(r.PostForm.Get("a")))
}

func post(url, ctype, body string) {
	resp, err := http.Post(url, ctype, strings.NewReader(body))
	if err != nil {
		fmt.Println("  client error:", err)
		return
	}
	b, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	fmt.Printf("  client: %s, resp.Close=%v, body %q\n", resp.Status, resp.Close, strings.TrimSpace(string(b)))
}

func rawRequest(addr, request string) string {
	c, err := net.Dial("tcp", addr)
	if err != nil {
		return err.Error()
	}
	defer c.Close()
	go io.WriteString(c, request)
	line, err := bufio.NewReader(c).ReadString('\n')
	if err != nil {
		return "read error: " + err.Error()
	}
	return strings.TrimSpace(line)
}

func main() {
	small := `{"name":"cup"}`
	big := `{"pad":"` + strings.Repeat("x", 2048) + `"}`

	fmt.Println("== MaxBytesReader(1 KiB) + json.Decoder")
	s1 := httptest.NewServer(http.HandlerFunc(decodeLimited))
	post(s1.URL, "application/json", small)
	post(s1.URL, "application/json", big)
	s1.Close()

	fmt.Println("== io.LimitReader(1 KiB) instead")
	s2 := httptest.NewServer(http.HandlerFunc(readLimitReader))
	post(s2.URL, "application/json", big)
	s2.Close()

	fmt.Println("== ParseForm with no MaxBytesReader (10 MB cap)")
	s3 := httptest.NewServer(http.HandlerFunc(form))
	post(s3.URL, "application/x-www-form-urlencoded", "a="+strings.Repeat("x", 9<<20))
	post(s3.URL, "application/x-www-form-urlencoded", "a="+strings.Repeat("x", 11<<20))
	s3.Close()

	fmt.Println("== Header limits (default Server: MaxHeaderBytes 1 MB, MaxHeaderValueCount 500)")
	s4 := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "ok") }))
	addr := s4.Listener.Addr().String()
	fmt.Println("  900 KB header :", rawRequest(addr, "GET / HTTP/1.1\r\nHost: x\r\nX-Big: "+strings.Repeat("a", 900<<10)+"\r\n\r\n"))
	fmt.Println("  1.2 MB header :", rawRequest(addr, "GET / HTTP/1.1\r\nHost: x\r\nX-Big: "+strings.Repeat("a", 1200<<10)+"\r\n\r\n"))
	var many strings.Builder
	for i := range 501 {
		fmt.Fprintf(&many, "X-V: %d\r\n", i)
	}
	fmt.Println("  501 header lines:", rawRequest(addr, "GET / HTTP/1.1\r\nHost: x\r\n"+many.String()+"\r\n"))
	fmt.Println("  499 header lines:", rawRequest(addr, "GET / HTTP/1.1\r\nHost: x\r\n"+strings.Repeat("X-V: 1\r\n", 499)+"\r\n"))
	s4.Close()
}
