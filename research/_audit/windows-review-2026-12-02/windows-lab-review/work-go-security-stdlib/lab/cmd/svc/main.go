package main

import (
	"bufio"
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"expvar"
	"fmt"
	"io"
	"math"
	"net"
	"net/http"
	"net/http/httptest"
	"net/http/pprof"
	"os"
	"runtime"
	"runtime/debug"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// ---------- helpers
func countingServer(h http.Handler) (*httptest.Server, *atomic.Int64) {
	var n atomic.Int64
	srv := httptest.NewUnstartedServer(h)
	srv.Config.ConnState = func(c net.Conn, s http.ConnState) {
		if s == http.StateNew {
			n.Add(1)
		}
	}
	srv.Start()
	return srv, &n
}

func ok(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "ok") }

// ---------- O1
func o1() {
	fmt.Println("== GB-O1 transport per request (100 sequential GETs)")
	run := func(name string, mk func() *http.Client) {
		srv, n := countingServer(http.HandlerFunc(ok))
		defer srv.Close()
		g0 := runtime.NumGoroutine()
		shared := mk()
		for i := range 100 {
			c := shared
			if name != "shared client" {
				c = mk()
			}
			_ = i
			resp, err := c.Get(srv.URL)
			if err != nil {
				fmt.Println(err)
				return
			}
			io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
		}
		time.Sleep(100 * time.Millisecond)
		fmt.Printf("   %-28s server conns=%d goroutines +%d\n", name, n.Load(), runtime.NumGoroutine()-g0)
	}
	run("shared client", func() *http.Client { return &http.Client{} })
	run("new http.Client{} per req", func() *http.Client { return &http.Client{} })
	run("new &http.Transport{} per req", func() *http.Client { return &http.Client{Transport: &http.Transport{}} })
	run("DefaultTransport.Clone() per req", func() *http.Client {
		return &http.Client{Transport: http.DefaultTransport.(*http.Transport).Clone()}
	})
}

// ---------- O2
func o2() {
	fmt.Println("== GB-O2 drain (20 sequential GETs, shared client)")
	bodies := map[string]http.HandlerFunc{
		"10KiB Content-Length": func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Length", "10240")
			w.Write(make([]byte, 10240))
		},
		"10KiB chunked": func(w http.ResponseWriter, r *http.Request) {
			for range 10 {
				w.Write(make([]byte, 1024))
				w.(http.Flusher).Flush()
			}
		},
		"1MiB": func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Length", strconv.Itoa(1<<20))
			w.Write(make([]byte, 1<<20))
		},
		"2KiB second half 200ms late": func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Length", "2048")
			w.Write(make([]byte, 1024))
			w.(http.Flusher).Flush()
			time.Sleep(200 * time.Millisecond)
			w.Write(make([]byte, 1024))
		},
	}
	modes := []string{"close unread", "drain EOF", "drain <=64KiB"}
	for _, name := range []string{"10KiB Content-Length", "10KiB chunked", "1MiB", "2KiB second half 200ms late"} {
		fmt.Printf("   %-28s", name)
		for _, m := range modes {
			srv, n := countingServer(bodies[name])
			c := &http.Client{Transport: http.DefaultTransport.(*http.Transport).Clone()}
			for range 20 {
				resp, err := c.Get(srv.URL)
				if err != nil {
					fmt.Println(err)
					break
				}
				switch m {
				case "drain EOF":
					io.Copy(io.Discard, resp.Body)
				case "drain <=64KiB":
					io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
				}
				resp.Body.Close()
			}
			fmt.Printf(" | %s: %d", m, n.Load())
			srv.Close()
		}
		fmt.Println()
	}
}

// ---------- O3
func o3() {
	proxy := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, "answered by the proxy for "+r.URL.String())
	}))
	os.Setenv("HTTP_PROXY", proxy.URL)
	fmt.Println("== GB-O3 zero Transport vs Clone, HTTP_PROXY=", os.Getenv("HTTP_PROXY"))
	z := &http.Transport{}
	c := http.DefaultTransport.(*http.Transport).Clone()
	desc := func(t *http.Transport) string {
		return fmt.Sprintf("Proxy=%v DialContext=%v MaxIdleConns=%d IdleConnTimeout=%v TLSHandshakeTimeout=%v ExpectContinueTimeout=%v ForceAttemptHTTP2=%v",
			t.Proxy != nil, t.DialContext != nil, t.MaxIdleConns, t.IdleConnTimeout, t.TLSHandshakeTimeout, t.ExpectContinueTimeout, t.ForceAttemptHTTP2)
	}
	fmt.Println("   zero :", desc(z))
	fmt.Println("   clone:", desc(c))
	for name, t := range map[string]*http.Transport{"zero": z, "clone": c} {
		resp, err := (&http.Client{Transport: t, Timeout: 3 * time.Second}).Get("http://inventory.internal/items")
		if err != nil {
			fmt.Printf("   %s GET: %v\n", name, err)
			continue
		}
		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		fmt.Printf("   %s GET: %d %q\n", name, resp.StatusCode, b)
	}
}

// ---------- O4
func timeWait() int {
	n := 0
	for _, f := range []string{"/proc/net/tcp", "/proc/net/tcp6"} {
		b, err := os.ReadFile(f)
		if err != nil {
			continue
		}
		for _, l := range strings.Split(string(b), "\n")[1:] {
			fs := strings.Fields(l)
			if len(fs) > 3 && fs[3] == "06" {
				n++
			}
		}
	}
	return n
}

func o4() {
	fmt.Println("== GB-O4 50 concurrent x 5 rounds")
	for _, per := range []int{0, 50} {
		srv, n := countingServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			time.Sleep(20 * time.Millisecond)
			io.WriteString(w, "ok")
		}))
		tw0 := timeWait()
		t := http.DefaultTransport.(*http.Transport).Clone()
		t.MaxIdleConnsPerHost = per
		c := &http.Client{Transport: t}
		var rounds []int64
		prev := int64(0)
		for range 5 {
			var wg sync.WaitGroup
			for range 50 {
				wg.Go(func() {
					resp, err := c.Get(srv.URL)
					if err == nil {
						io.Copy(io.Discard, resp.Body)
						resp.Body.Close()
					}
				})
			}
			wg.Wait()
			cur := n.Load()
			rounds = append(rounds, cur-prev)
			prev = cur
		}
		fmt.Printf("   MaxIdleConnsPerHost=%d new conns per round=%v total=%d TIME-WAIT=%d\n", per, rounds, n.Load(), timeWait()-tw0)
		srv.Close()
	}
}

// ---------- O5
func o5() {
	fmt.Println("== GB-O5 pprof/expvar; os.Args =", os.Args)
	_ = expvar.Handler
	// DefaultServeMux already has pprof (imported) and expvar handlers via init.
	def := httptest.NewServer(nil)
	own := http.NewServeMux()
	own.HandleFunc("GET /hello", ok)
	ownSrv := httptest.NewServer(own)
	admin := http.NewServeMux()
	admin.HandleFunc("/debug/pprof/", pprof.Index)
	admin.HandleFunc("/debug/pprof/cmdline", pprof.Cmdline)
	admin.Handle("/debug/vars", expvar.Handler())
	adminSrv := httptest.NewServer(admin)
	for _, s := range []struct {
		name string
		url  string
	}{{"DefaultServeMux", def.URL}, {"own mux", ownSrv.URL}, {"admin", adminSrv.URL}} {
		for _, p := range []string{"/debug/pprof/", "/debug/pprof/cmdline", "/debug/vars", "/debug/pprof/goroutine?debug=1", "/hello"} {
			resp, err := http.Get(s.url + p)
			if err != nil {
				fmt.Println(err)
				continue
			}
			b, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			fmt.Printf("   %-16s %-32s %d secret=%v\n", s.name, p, resp.StatusCode, strings.Contains(string(b), "s3cret"))
		}
	}
}

// ---------- O7: fake driver
type fdrv struct{}
type fconn struct{}
type frows struct{ done bool }

func (fdrv) Open(string) (driver.Conn, error)          { return fconn{}, nil }
func (fconn) Prepare(string) (driver.Stmt, error)       { return nil, errors.New("no") }
func (fconn) Close() error                              { return nil }
func (fconn) Begin() (driver.Tx, error)                 { return nil, errors.New("no") }
func (fconn) QueryContext(ctx context.Context, q string, a []driver.NamedValue) (driver.Rows, error) {
	return &frows{}, nil
}
func (*frows) Columns() []string { return []string{"total"} }
func (*frows) Close() error      { return nil }
func (r *frows) Next(d []driver.Value) error {
	if r.done {
		return io.EOF
	}
	r.done = true
	d[0] = int64(42)
	return nil
}

func o7() {
	sql.Register("fake", fdrv{})
	fmt.Println("== GB-O7 shutdown order")
	for _, order := range []string{"db first", "server first"} {
		db, _ := sql.Open("fake", "")
		db.SetMaxIdleConns(0)
		mux := http.NewServeMux()
		mux.HandleFunc("/order", func(w http.ResponseWriter, r *http.Request) {
			time.Sleep(200 * time.Millisecond)
			var total int
			if err := db.QueryRowContext(context.Background(), "select").Scan(&total); err != nil {
				fmt.Println("   handler: query failed:", err)
				http.Error(w, "internal error", 500)
				return
			}
			fmt.Fprintf(w, "order total %d", total)
		})
		srv := httptest.NewServer(mux)
		done := make(chan string)
		go func() {
			resp, err := http.Get(srv.URL + "/order")
			if err != nil {
				done <- err.Error()
				return
			}
			b, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			done <- fmt.Sprintf("%d %q", resp.StatusCode, b)
		}()
		time.Sleep(50 * time.Millisecond)
		if order == "db first" {
			fmt.Println("   db.Close:", db.Close())
			srv.Config.Shutdown(context.Background())
		} else {
			fmt.Println("   Shutdown:", srv.Config.Shutdown(context.Background()))
			fmt.Println("   db.Close:", db.Close())
		}
		fmt.Printf("   %s -> client got %s\n", order, <-done)
	}
}

// ---------- O7b: ListenAndServe returns immediately on Shutdown
func o7b() {
	fmt.Println("== GB-O7 check: Serve returns before Shutdown has drained")
	l, _ := net.Listen("tcp", "127.0.0.1:0")
	srv := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(300 * time.Millisecond)
		io.WriteString(w, "done")
	})}
	start := time.Now()
	go func() {
		resp, err := http.Get("http://" + l.Addr().String())
		if err == nil {
			resp.Body.Close()
			fmt.Printf("   %4dms client got %d\n", time.Since(start).Milliseconds(), resp.StatusCode)
		}
	}()
	go func() {
		time.Sleep(50 * time.Millisecond)
		err := srv.Shutdown(context.Background())
		fmt.Printf("   %4dms Shutdown returned %v\n", time.Since(start).Milliseconds(), err)
	}()
	err := srv.Serve(l)
	fmt.Printf("   %4dms Serve returned %v (a deferred db.Close in main would run now)\n", time.Since(start).Milliseconds(), err)
	time.Sleep(500 * time.Millisecond)
}

// ---------- O10
func o10() {
	fmt.Println("== GB-O10 container limits")
	cpu, _ := os.ReadFile("/sys/fs/cgroup/cpu.max")
	mem, _ := os.ReadFile("/sys/fs/cgroup/memory.max")
	lim := debug.SetMemoryLimit(-1)
	ls := strconv.FormatInt(lim, 10)
	if lim == math.MaxInt64 {
		ls = "MaxInt64 (no limit)"
	}
	fmt.Printf("   cpu.max=%q memory.max=%q NumCPU=%d GOMAXPROCS=%d memlimit=%s GOMEMLIMIT=%q\n",
		strings.TrimSpace(string(cpu)), strings.TrimSpace(string(mem)), runtime.NumCPU(), runtime.GOMAXPROCS(0), ls, os.Getenv("GOMEMLIMIT"))
	if m, err := strconv.ParseInt(strings.TrimSpace(string(mem)), 10, 64); err == nil {
		f := int64(float64(m) * 0.9)
		i := m / 10 * 9
		j := m * 9 / 10
		fmt.Printf("   90%% of memory.max: float=%d (%.1f MiB) m/10*9=%d m*9/10=%d\n", f, float64(f)/(1<<20), i, j)
	}
}

// ---------- O11
type recNo struct {
	http.ResponseWriter
	status int
}

func (r *recNo) WriteHeader(c int) { r.status = c; r.ResponseWriter.WriteHeader(c) }

type recYes struct {
	http.ResponseWriter
	status int
}

func (r *recYes) WriteHeader(c int)                  { r.status = c; r.ResponseWriter.WriteHeader(c) }
func (r *recYes) Unwrap() http.ResponseWriter         { return r.ResponseWriter }

func o11() {
	fmt.Println("== GB-O11 ResponseController through a wrapper")
	sse := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		rc := http.NewResponseController(w)
		fmt.Fprint(w, "data: one\n\n")
		ferr := rc.Flush()
		derr := rc.SetWriteDeadline(time.Now().Add(time.Second))
		_, isF := w.(http.Flusher)
		fmt.Printf("   handler: Flush=%v (ErrNotSupported=%v) SetWriteDeadline=%v w.(http.Flusher)=%v\n", ferr, errors.Is(ferr, http.ErrNotSupported), derr, isF)
		time.Sleep(400 * time.Millisecond)
		fmt.Fprint(w, "data: two\n\n")
	})
	for _, name := range []string{"no Unwrap", "Unwrap"} {
		var h http.Handler
		if name == "no Unwrap" {
			h = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { sse.ServeHTTP(&recNo{ResponseWriter: w}, r) })
		} else {
			h = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { sse.ServeHTTP(&recYes{ResponseWriter: w}, r) })
		}
		srv := httptest.NewServer(h)
		start := time.Now()
		resp, err := http.Get(srv.URL)
		if err != nil {
			fmt.Println(err)
			continue
		}
		br := bufio.NewReader(resp.Body)
		line, _ := br.ReadString('\n')
		fmt.Printf("   %-9s first event %q after %dms\n", name, strings.TrimSpace(line), time.Since(start).Milliseconds())
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
		srv.Close()
	}
}

// ---------- O12
func o12() {
	fmt.Println("== GB-O12 WriteTimeout vs TimeoutHandler vs context middleware")
	slow := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		select {
		case <-time.After(500 * time.Millisecond):
			_, err := io.WriteString(w, "done")
			fmt.Printf("   handler finished at %dms, Write err=%v\n", time.Since(start).Milliseconds(), err)
		case <-r.Context().Done():
			fmt.Printf("   handler stopped at %dms: %v\n", time.Since(start).Milliseconds(), r.Context().Err())
			if errors.Is(r.Context().Err(), context.DeadlineExceeded) {
				http.Error(w, "deadline exceeded", 503)
			}
		}
	})
	mw := func(h http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ctx, cancel := context.WithTimeout(r.Context(), 100*time.Millisecond)
			defer cancel()
			h.ServeHTTP(w, r.WithContext(ctx))
		})
	}
	cases := []struct {
		name string
		h    http.Handler
		wt   time.Duration
	}{
		{"WriteTimeout=100ms", slow, 100 * time.Millisecond},
		{"TimeoutHandler 100ms", http.TimeoutHandler(slow, 100*time.Millisecond, "timed out"), 0},
		{"ctx middleware 100ms", mw(slow), 0},
	}
	for _, c := range cases {
		srv := httptest.NewUnstartedServer(c.h)
		srv.Config.WriteTimeout = c.wt
		srv.Start()
		resp, err := http.Get(srv.URL)
		if err != nil {
			fmt.Printf("   %-22s client err: %v\n", c.name, err)
		} else {
			b, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			fmt.Printf("   %-22s client got %d %q\n", c.name, resp.StatusCode, strings.TrimSpace(string(b)))
		}
		time.Sleep(600 * time.Millisecond)
		srv.Close()
	}
}

// ---------- O6 readiness timeline (signal simulated by a channel)
func o6() {
	fmt.Println("== GB-O6 readiness on shutdown")
	start := time.Now()
	ts := func() int64 { return time.Since(start).Milliseconds() }
	var ready atomic.Bool
	ready.Store(true)
	mux := http.NewServeMux()
	mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if !ready.Load() {
			http.Error(w, "shutting down", 503)
			return
		}
		w.WriteHeader(200)
	})
	mux.HandleFunc("GET /slow", func(w http.ResponseWriter, r *http.Request) { time.Sleep(600 * time.Millisecond) })
	l, _ := net.Listen("tcp", "127.0.0.1:0")
	srv := &http.Server{Handler: mux}
	go srv.Serve(l)
	base := "http://" + l.Addr().String()
	probe := func() string {
		c := &http.Client{Transport: &http.Transport{DisableKeepAlives: true}, Timeout: time.Second}
		var out []string
		for _, p := range []string{"/livez", "/readyz"} {
			resp, err := c.Get(base + p)
			if err != nil {
				out = append(out, p+"=refused")
				continue
			}
			resp.Body.Close()
			out = append(out, fmt.Sprintf("%s=%d", p, resp.StatusCode))
		}
		return strings.Join(out, " ")
	}
	fmt.Printf("   %4dms %s\n", ts(), probe())
	go func() {
		fmt.Printf("   %4dms slow request starts\n", ts())
		resp, err := (&http.Client{Transport: &http.Transport{DisableKeepAlives: true}}).Get(base + "/slow")
		if err == nil {
			resp.Body.Close()
			fmt.Printf("   %4dms slow request got %d\n", ts(), resp.StatusCode)
		}
	}()
	time.Sleep(100 * time.Millisecond)
	fmt.Printf("   %4dms SIGTERM (simulated)\n", ts())
	ready.Store(false)
	fmt.Printf("   %4dms ready=false; probes: %s\n", ts(), probe())
	time.Sleep(300 * time.Millisecond)
	fmt.Printf("   %4dms Shutdown called\n", ts())
	err := srv.Shutdown(context.Background())
	fmt.Printf("   %4dms Shutdown returned %v; probes: %s\n", ts(), err, probe())
}

func main() {
	switch os.Args[1] {
	case "o1srv":
		http.ListenAndServe("127.0.0.1:18080", http.HandlerFunc(ok))
	case "o1cli":
		g0 := runtime.NumGoroutine()
		for range 100 {
			c := &http.Client{Transport: &http.Transport{}}
			resp, err := c.Get("http://127.0.0.1:18080/")
			if err != nil {
				fmt.Println(err)
				return
			}
			io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
		}
		time.Sleep(100 * time.Millisecond)
		fmt.Printf("   client-only process, new &http.Transport{} per req: goroutines +%d\n", runtime.NumGoroutine()-g0)
	case "o1":
		o1()
	case "o2":
		o2()
	case "o3":
		o3()
	case "o4":
		o4()
	case "o5":
		o5()
	case "o6":
		o6()
	case "o7":
		o7()
		o7b()
	case "o10":
		o10()
	case "o11":
		o11()
	case "o12":
		o12()
	}
}
