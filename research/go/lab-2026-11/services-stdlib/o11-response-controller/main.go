// GB-O11: a status-recording middleware for access logs, with and without an Unwrap method,
// in front of a handler that streams with http.ResponseController.
package main

import (
	"bufio"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"time"
)

type recorder struct {
	http.ResponseWriter
	status int
}

func (r *recorder) WriteHeader(code int) { r.status = code; r.ResponseWriter.WriteHeader(code) }

type recorderWithUnwrap struct{ recorder }

func (r *recorderWithUnwrap) Unwrap() http.ResponseWriter { return r.ResponseWriter }

var logger = slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
	if a.Key == slog.TimeKey {
		return slog.Attr{}
	}
	return a
}}))

func accessLog(next http.Handler, unwrap bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		var rw http.ResponseWriter
		var rec *recorder
		if unwrap {
			x := &recorderWithUnwrap{recorder{ResponseWriter: w, status: http.StatusOK}}
			rw, rec = x, &x.recorder
		} else {
			rec = &recorder{ResponseWriter: w, status: http.StatusOK}
			rw = rec
		}
		next.ServeHTTP(rw, r)
		logger.Info("access", "method", r.Method, "path", r.URL.Path, "status", rec.status,
			"unwrap", unwrap, "ms", time.Since(start).Round(100*time.Millisecond).Milliseconds())
	})
}

func events(w http.ResponseWriter, r *http.Request) {
	rc := http.NewResponseController(w)
	_, isFlusher := w.(http.Flusher)
	w.Header().Set("Content-Type", "text/event-stream")
	for i := 1; i <= 2; i++ {
		fmt.Fprintf(w, "data: tick %d\n\n", i)
		err := rc.Flush()
		fmt.Printf("  handler: w.(http.Flusher)=%v rc.Flush() -> %v (errors.Is ErrNotSupported: %v)\n",
			isFlusher, err, errors.Is(err, http.ErrNotSupported))
		time.Sleep(200 * time.Millisecond)
	}
	err := rc.SetWriteDeadline(time.Now().Add(time.Minute))
	fmt.Printf("  handler: rc.SetWriteDeadline -> %v\n", err)
}

func main() {
	for _, unwrap := range []bool{false, true} {
		fmt.Printf("middleware with Unwrap=%v\n", unwrap)
		srv := httptest.NewServer(accessLog(http.HandlerFunc(events), unwrap))
		t0 := time.Now()
		resp, err := http.Get(srv.URL + "/events")
		if err != nil {
			panic(err)
		}
		line, _ := bufio.NewReader(resp.Body).ReadString('\n')
		fmt.Printf("  client: first event %q after %d ms (handler runs 400 ms)\n", line, time.Since(t0).Round(100*time.Millisecond).Milliseconds())
		resp.Body.Close()
		time.Sleep(500 * time.Millisecond)
		srv.Close()
	}
}
