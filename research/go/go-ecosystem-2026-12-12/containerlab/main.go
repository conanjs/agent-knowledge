// Command app is the container lab: one static binary with several modes.
//
//	app info            print what the process sees inside its container
//	app serve           HTTP server with readiness, liveness and graceful shutdown
//	app health          probe http://127.0.0.1:8080/readyz (for HEALTHCHECK)
//	app watch <secs>    print GOMAXPROCS whenever it changes
//	app mem <live> <n>  keep <live> MiB reachable and allocate <n> MiB of garbage
package main

import (
	"context"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"os/user"
	"runtime"
	"runtime/debug"
	"strconv"
	"strings"
	"sync/atomic"
	"syscall"
	"time"
)

var start = time.Now()

func logf(format string, args ...any) {
	fmt.Printf("[%5dms] %s\n", time.Since(start).Milliseconds(), fmt.Sprintf(format, args...))
}

func readFile(p string) string {
	b, err := os.ReadFile(p)
	if err != nil {
		return "error: " + err.Error()
	}
	return strings.TrimSpace(string(b))
}

func memLimit() string {
	l := debug.SetMemoryLimit(-1)
	if l == int64(^uint64(0)>>1) {
		return "MaxInt64 (no limit)"
	}
	return fmt.Sprintf("%d bytes (%.1f MiB)", l, float64(l)/(1<<20))
}

func info() {
	fmt.Printf("uid=%d gid=%d\n", os.Getuid(), os.Getgid())
	if u, err := user.Current(); err != nil {
		fmt.Printf("user.Current: error: %v\n", err)
	} else {
		fmt.Printf("user.Current: username=%s home=%s\n", u.Username, u.HomeDir)
	}
	fmt.Printf("NumCPU=%d GOMAXPROCS=%d\n", runtime.NumCPU(), runtime.GOMAXPROCS(0))
	fmt.Printf("cpu.max=%q memory.max=%q\n", readFile("/sys/fs/cgroup/cpu.max"), readFile("/sys/fs/cgroup/memory.max"))
	fmt.Printf("memory limit (debug.SetMemoryLimit(-1)) = %s\n", memLimit())
	if loc, err := time.LoadLocation("America/New_York"); err != nil {
		fmt.Printf("time.LoadLocation(America/New_York): error: %v\n", err)
	} else {
		t := time.Date(2026, 12, 12, 12, 0, 0, 0, time.UTC).In(loc)
		fmt.Printf("time.LoadLocation(America/New_York): ok, 2026-12-12 12:00 UTC = %s\n", t.Format("15:04 MST"))
	}
	pool, err := x509.SystemCertPool()
	if err != nil {
		fmt.Printf("x509.SystemCertPool: error: %v\n", err)
	} else {
		fmt.Printf("x509.SystemCertPool: empty=%v\n", pool.Equal(x509.NewCertPool()))
	}
	if b, err := os.ReadFile("/etc/ssl/certs/ca-certificates.crt"); err == nil {
		fmt.Printf("/etc/ssl/certs/ca-certificates.crt: %d certificates\n", strings.Count(string(b), "BEGIN CERTIFICATE"))
	} else {
		fmt.Printf("/etc/ssl/certs/ca-certificates.crt: %v\n", err)
	}
	fmt.Printf("ip_unprivileged_port_start=%s\n", readFile("/proc/sys/net/ipv4/ip_unprivileged_port_start"))
	if ln, err := net.Listen("tcp", ":80"); err != nil {
		fmt.Printf("listen :80: error: %v\n", err)
	} else {
		fmt.Println("listen :80: ok")
		ln.Close()
	}
	fmt.Printf("PID=%d\n", os.Getpid())
}

func serve() {
	grace := 300 * time.Millisecond
	if v := os.Getenv("SHUTDOWN_GRACE"); v != "" {
		grace, _ = time.ParseDuration(v)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)
	defer stop()

	var ready atomic.Bool
	mux := http.NewServeMux()
	mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusOK) })
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if !ready.Load() {
			http.Error(w, "not ready", http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusOK)
	})
	mux.HandleFunc("GET /slow", func(w http.ResponseWriter, r *http.Request) {
		logf("slow request started")
		time.Sleep(2 * time.Second)
		fmt.Fprintln(w, "slow done")
		logf("slow request finished")
	})
	srv := &http.Server{Addr: ":8080", Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	errc := make(chan error, 1)
	go func() { errc <- srv.ListenAndServe() }()
	ready.Store(true)
	logf("listening on :8080 as uid=%d, PID=%d, GOMAXPROCS=%d", os.Getuid(), os.Getpid(), runtime.GOMAXPROCS(0))

	select {
	case err := <-errc:
		logf("server failed: %v", err)
		os.Exit(1)
	case <-ctx.Done():
	}
	stop() // a second SIGTERM now gets the default action (exit)
	logf("signal received: %v; readiness -> 503, waiting %s", context.Cause(ctx), grace)
	ready.Store(false)
	time.Sleep(grace)
	logf("calling Shutdown")
	sctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	err := srv.Shutdown(sctx)
	logf("Shutdown returned: %v; ListenAndServe returned: %v", err, <-errc)
	logf("exiting with status 0")
}

func health() {
	c := http.Client{Timeout: 800 * time.Millisecond}
	resp, err := c.Get("http://127.0.0.1:8080/readyz")
	if err != nil {
		os.Exit(1)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		os.Exit(1)
	}
}

func watch(secs int) {
	last := 0
	for end := time.Now().Add(time.Duration(secs) * time.Second); time.Now().Before(end); time.Sleep(100 * time.Millisecond) {
		if p := runtime.GOMAXPROCS(0); p != last {
			logf("GOMAXPROCS=%d cpu.max=%q", p, readFile("/sys/fs/cgroup/cpu.max"))
			last = p
		}
	}
}

var sink []byte

func mem(liveMiB, garbageMiB int) {
	logf("memory limit=%s GOGC=%q live=%d MiB garbage=%d MiB", memLimit(), os.Getenv("GOGC"), liveMiB, garbageMiB)
	live := make([][]byte, liveMiB)
	for i := range live {
		live[i] = make([]byte, 1<<20)
		for j := 0; j < len(live[i]); j += 4096 {
			live[i][j] = 1
		}
	}
	for i := 0; i < garbageMiB; i++ {
		b := make([]byte, 1<<20)
		for j := 0; j < len(b); j += 4096 {
			b[j] = 1
		}
		sink = b
	}
	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)
	logf("done: NumGC=%d HeapSys=%.0f MiB Sys-HeapReleased=%.0f MiB live[0][0]=%d",
		ms.NumGC, float64(ms.HeapSys)/(1<<20), float64(ms.Sys-ms.HeapReleased)/(1<<20), live[0][0])
}

func atoi(s string) int {
	n, err := strconv.Atoi(s)
	if err != nil {
		panic(errors.New("bad number " + s))
	}
	return n
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: app info|serve|health|watch <secs>|mem <live> <garbage>")
		os.Exit(2)
	}
	switch os.Args[1] {
	case "info":
		info()
	case "serve":
		serve()
	case "health":
		health()
	case "watch":
		watch(atoi(os.Args[2]))
	case "mem":
		mem(atoi(os.Args[2]), atoi(os.Args[3]))
	default:
		os.Exit(2)
	}
}
