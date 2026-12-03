// GB-O2: what closing a response body unread does to connection reuse in Go 1.27.
// 20 sequential GETs per row with one shared client; the server counts accepted TCP connections,
// and httptrace reports whether each request got a reused connection.
package main

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/http/httptrace"
	"strings"
	"sync/atomic"
	"time"
)

var opened atomic.Int64

func handler(w http.ResponseWriter, r *http.Request) {
	switch r.URL.Path {
	case "/small": // 10 KiB, Content-Length set
		w.Header().Set("Content-Length", "10240")
		io.WriteString(w, strings.Repeat("x", 10240))
	case "/big": // 1 MiB, Content-Length set
		w.Header().Set("Content-Length", "1048576")
		io.WriteString(w, strings.Repeat("x", 1048576))
	case "/chunked": // 10 KiB, chunked (no Content-Length)
		io.WriteString(w, strings.Repeat("x", 5120))
		w.(http.Flusher).Flush()
		io.WriteString(w, strings.Repeat("x", 5120))
	case "/slow": // 2 KiB, the second half 200 ms later
		w.Header().Set("Content-Length", "2048")
		io.WriteString(w, strings.Repeat("x", 1024))
		w.(http.Flusher).Flush()
		time.Sleep(200 * time.Millisecond)
		io.WriteString(w, strings.Repeat("x", 1024))
	}
}

func main() {
	srv := httptest.NewUnstartedServer(http.HandlerFunc(handler))
	srv.Config.ConnState = func(_ net.Conn, s http.ConnState) {
		if s == http.StateNew {
			opened.Add(1)
		}
	}
	srv.Start()
	defer srv.Close()
	client := &http.Client{Timeout: 5 * time.Second}

	strategies := []struct {
		name string
		f    func(io.ReadCloser)
	}{
		{"Close only (body unread)", func(b io.ReadCloser) { b.Close() }},
		{"io.Copy(io.Discard) then Close", func(b io.ReadCloser) { io.Copy(io.Discard, b); b.Close() }},
		{"drain at most 64 KiB then Close", func(b io.ReadCloser) { io.Copy(io.Discard, io.LimitReader(b, 64<<10)); b.Close() }},
		{"Close only, 100 ms pause after", func(b io.ReadCloser) { b.Close(); time.Sleep(100 * time.Millisecond) }},
	}
	for _, path := range []string{"/small", "/chunked", "/big", "/slow"} {
		for _, st := range strategies {
			client.CloseIdleConnections()
			time.Sleep(50 * time.Millisecond)
			start := opened.Load()
			reused := 0

			for range 20 {
				trace := &httptrace.ClientTrace{GotConn: func(info httptrace.GotConnInfo) {
					if info.Reused {
						reused++
					}
				}}
				req, _ := http.NewRequestWithContext(httptrace.WithClientTrace(context.Background(), trace), "GET", srv.URL+path, nil)
				resp, err := client.Do(req)
				if err != nil {
					panic(err)
				}
				st.f(resp.Body)
			}
			fmt.Printf("%-9s %-33s new connections=%2d reused=%2d of 20\n", path, st.name, opened.Load()-start, reused)
		}
	}
}
