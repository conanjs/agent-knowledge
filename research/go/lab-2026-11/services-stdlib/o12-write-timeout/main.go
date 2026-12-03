// GB-O12: what a slow handler (500 ms) does under Server.WriteTimeout (100 ms), under
// http.TimeoutHandler (100 ms), and under a middleware that sets a 100 ms context deadline.
package main

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"time"
)

var t0 time.Time

func ms() int64 { return time.Since(t0).Round(10 * time.Millisecond).Milliseconds() }

// slow does 500 ms of work unless its request context ends first.
func slow(w http.ResponseWriter, r *http.Request) {
	select {
	case <-time.After(500 * time.Millisecond):
		_, err := io.WriteString(w, "done")
		fmt.Printf("  %4d ms handler: finished work, Write error: %v\n", ms(), err)
	case <-r.Context().Done():
		fmt.Printf("  %4d ms handler: stopped early: %v\n", ms(), context.Cause(r.Context()))
	}
}

func deadline(d time.Duration, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), d)
		defer cancel()
		next.ServeHTTP(w, r.WithContext(ctx))
		if ctx.Err() != nil {
			http.Error(w, "deadline exceeded", http.StatusServiceUnavailable)
		}
	})
}

func try(name string, srv *httptest.Server) {
	defer srv.Close()
	fmt.Println(name)
	t0 = time.Now()
	resp, err := http.Get(srv.URL)
	if err != nil {
		fmt.Printf("  %4d ms client: error: %v\n", ms(), err)
	} else {
		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		fmt.Printf("  %4d ms client: %d %q\n", ms(), resp.StatusCode, b)
	}
	time.Sleep(600 * time.Millisecond) // let the handler finish before the next case
}

func main() {
	s := httptest.NewUnstartedServer(http.HandlerFunc(slow))
	s.Config.WriteTimeout = 100 * time.Millisecond
	s.Start()
	try("Server.WriteTimeout = 100 ms", s)
	try("http.TimeoutHandler(h, 100 ms)", httptest.NewServer(http.TimeoutHandler(http.HandlerFunc(slow), 100*time.Millisecond, "timed out")))
	try("context deadline middleware, 100 ms", httptest.NewServer(deadline(100*time.Millisecond, http.HandlerFunc(slow))))
}
