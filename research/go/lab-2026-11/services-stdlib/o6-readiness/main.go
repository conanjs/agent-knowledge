// GB-O6: separate liveness and readiness endpoints; on SIGTERM readiness fails first,
// the server keeps serving for a drain delay, then Shutdown drains in-flight requests.
// A probe goroutine plays the kubelet; the program sends SIGTERM to itself.
package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/signal"
	"sync/atomic"
	"syscall"
	"time"
)

var start = time.Now()

func logf(format string, a ...any) {
	fmt.Printf("%5d ms  %s\n", time.Since(start).Round(10*time.Millisecond).Milliseconds(), fmt.Sprintf(format, a...))
}

func status(url string) string {
	c := &http.Client{Timeout: time.Second}
	resp, err := c.Get(url)
	if err != nil {
		var op *net.OpError
		if errors.As(err, &op) {
			return "refused"
		}
		return err.Error()
	}
	io.Copy(io.Discard, resp.Body)
	resp.Body.Close()
	return fmt.Sprint(resp.StatusCode)
}

func main() {
	const drainDelay = 400 * time.Millisecond // in a cluster: longer than readiness periodSeconds × failureThreshold
	var ready atomic.Bool
	mux := http.NewServeMux()
	mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "ok") })
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if !ready.Load() {
			http.Error(w, "shutting down", http.StatusServiceUnavailable)
			return
		}
		io.WriteString(w, "ok")
	})
	mux.HandleFunc("GET /work", func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(600 * time.Millisecond)
		io.WriteString(w, "done")
	})
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		panic(err)
	}
	base := "http://" + ln.Addr().String()
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	served := make(chan error, 1)
	go func() { served <- srv.Serve(ln) }()
	ready.Store(true) // dependencies are up: start taking traffic

	// The "kubelet": probe both endpoints every 100 ms and print changes.
	go func() {
		last := ""
		for {
			s := "livez=" + status(base+"/livez") + " readyz=" + status(base+"/readyz")
			if s != last {
				logf("probe: %s", s)
				last = s
			}
			time.Sleep(100 * time.Millisecond)
		}
	}()

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM)
	defer stop()
	time.AfterFunc(300*time.Millisecond, func() {
		go func() { logf("client: GET /work started"); logf("client: GET /work -> %s", status(base+"/work")) }()
		time.Sleep(50 * time.Millisecond)
		logf("SIGTERM sent")
		syscall.Kill(os.Getpid(), syscall.SIGTERM)
	})

	<-ctx.Done()
	stop()
	ready.Store(false) // 1. fail readiness: the endpoint controller stops routing new requests here
	logf("readiness set to false; still serving for %v", drainDelay)
	time.Sleep(drainDelay) // 2. keep serving while load balancers notice
	sctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	logf("Shutdown called")
	err = srv.Shutdown(sctx) // 3. stop accepting, wait for in-flight requests
	logf("Shutdown returned %v; Serve returned %v", err, <-served)
	logf("new request after Shutdown: %s", status(base+"/livez"))
}
