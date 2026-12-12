package main

import (
	"bytes"
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"go/ast"
	"go/format"
	"go/parser"
	"go/token"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/http/httptrace"
	"net/http/httputil"
	"net/url"
	"reflect"
	"runtime/metrics"
	"runtime/trace"
	"slices"
	"sort"
	"testing"
	"time"
)

//go:embed assets
var assetsDefault embed.FS

//go:embed all:assets
var assetsAll embed.FS

type secretToken string

func (secretToken) LogValue() slog.Value {
	return slog.StringValue("[REDACTED]")
}

type lazyCount struct {
	calls *int
}

func (l lazyCount) LogValue() slog.Value {
	*l.calls++
	return slog.StringValue("computed")
}

type authRT struct {
	base  http.RoundTripper
	token string
}

func (t *authRT) RoundTrip(req *http.Request) (*http.Response, error) {
	clone := req.Clone(req.Context())
	clone.Header.Set("X-Client-Auth", t.token)
	base := t.base
	if base == nil {
		base = http.DefaultTransport
	}
	return base.RoundTrip(clone)
}

func listFS(fsys fs.FS) []string {
	var out []string
	_ = fs.WalkDir(fsys, ".", func(p string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			out = append(out, p)
		}
		return nil
	})
	sort.Strings(out)
	return out
}

func main() {
	fmt.Println("=== 1. STYLE: NIL VS EMPTY SLICES & DEFENSIVE COPY ===")
	var nilSlice []string
	emptySlice := []string{}
	bNil, _ := json.Marshal(nilSlice)
	bEmpty, _ := json.Marshal(emptySlice)
	fmt.Printf("nilSlice: len=%d isNil=%v json=%s\n", len(nilSlice), nilSlice == nil, bNil)
	fmt.Printf("emptySlice: len=%d isNil=%v json=%s\n", len(emptySlice), emptySlice == nil, bEmpty)
	fmt.Printf("DeepEqual(nil, empty)=%v\n", reflect.DeepEqual(nilSlice, emptySlice))

	in := []int{1, 2, 3}
	uncopied := in
	copied := slices.Clone(in)
	in[0] = 99
	fmt.Printf("after caller mutates in[0]=99: uncopied=%v copied=%v\n", uncopied, copied)

	fmt.Println("\n=== 2. OBSERVABILITY: SLOG, RUNTIME/METRICS, FLIGHTRECORDER ===")
	var logBuf bytes.Buffer
	var lv slog.LevelVar // zero value is LevelInfo
	h := slog.NewJSONHandler(&logBuf, &slog.HandlerOptions{Level: &lv})
	logger := slog.New(h)
	lazyCalls := 0
	logger.Debug("hidden", "lazy", lazyCount{calls: &lazyCalls})
	fmt.Printf("LevelVar zero=%s debugLazyCalls=%d\n", lv.Level(), lazyCalls)
	lv.Set(slog.LevelDebug)
	logger.Debug("shown", "token", secretToken("sk-live-secret"), "lazy", lazyCount{calls: &lazyCalls})
	fmt.Printf("after lv.Set(Debug): debugLazyCalls=%d line=%s", lazyCalls, logBuf.String())

	// MultiHandler (Go 1.26+)
	var infoBuf, errBuf bytes.Buffer
	mh := slog.NewMultiHandler(
		slog.NewTextHandler(&infoBuf, &slog.HandlerOptions{Level: slog.LevelInfo}),
		slog.NewTextHandler(&errBuf, &slog.HandlerOptions{Level: slog.LevelError}),
	)
	fmt.Printf("MultiHandler Enabled(Info)=%v Enabled(Debug)=%v\n",
		mh.Enabled(context.Background(), slog.LevelInfo),
		mh.Enabled(context.Background(), slog.LevelDebug))
	slog.New(mh).Info("hello-multi")
	fmt.Printf("MultiHandler infoBufLen=%d errBufLen=%d\n", infoBuf.Len(), errBuf.Len())

	// AllocsPerRun: LogAttrs vs Info
	discardLogger := slog.New(slog.DiscardHandler)
	v1, v2 := 42, "ok"
	allocInfo := testing.AllocsPerRun(100, func() {
		discardLogger.Info("req", "code", v1, "status", v2)
	})
	allocAttrs := testing.AllocsPerRun(100, func() {
		discardLogger.LogAttrs(context.Background(), slog.LevelInfo, "req",
			slog.Int("code", v1), slog.String("status", v2))
	})
	// Also against a real JSONHandler writing to io.Discard
	realJSON := slog.New(slog.NewJSONHandler(io.Discard, nil))
	allocJSONInfo := testing.AllocsPerRun(100, func() {
		realJSON.Info("req", "code", v1, "status", v2)
	})
	allocJSONAttrs := testing.AllocsPerRun(100, func() {
		realJSON.LogAttrs(context.Background(), slog.LevelInfo, "req",
			slog.Int("code", v1), slog.String("status", v2))
	})
	fmt.Printf("AllocsPerRun(DiscardHandler): Info=%.0f LogAttrs=%.0f\n", allocInfo, allocAttrs)
	fmt.Printf("AllocsPerRun(JSONHandler->io.Discard): Info=%.0f LogAttrs=%.0f\n", allocJSONInfo, allocJSONAttrs)

	// runtime/metrics
	samples := []metrics.Sample{{Name: "/sched/pauses/total/gc:seconds"}}
	metrics.Read(samples)
	fmt.Printf("runtime/metrics /sched/pauses/total/gc:seconds kind=%v\n", samples[0].Value.Kind())

	// runtime/trace.FlightRecorder (Go 1.25+)
	fr := trace.NewFlightRecorder(trace.FlightRecorderConfig{
		MinAge:   2 * time.Second,
		MaxBytes: 1 << 20,
	})
	if err := fr.Start(); err != nil {
		fmt.Printf("FlightRecorder.Start error: %v\n", err)
	}
	fr2 := trace.NewFlightRecorder(trace.FlightRecorderConfig{})
	errSecond := fr2.Start()
	var traceBuf bytes.Buffer
	nBytes, errWrite := fr.WriteTo(&traceBuf)
	fr.Stop()
	fmt.Printf("FlightRecorder: enabledAfterStop=%v writeBytes=%d writeErr=%v secondStartErr=%v\n",
		fr.Enabled(), nBytes, errWrite, errSecond)

	fmt.Println("\n=== 3. AST & CODE GENERATION ===")
	checkGen := func(label, src string, mode parser.Mode) {
		fset := token.NewFileSet()
		f, err := parser.ParseFile(fset, "x.go", src, mode)
		fmt.Printf("IsGenerated(%s): err=%v isGen=%v\n", label, err, ast.IsGenerated(f))
	}
	checkGen("valid+ParseComments", "// Code generated by tool; DO NOT EDIT.\n\npackage p\n", parser.ParseComments)
	checkGen("valid+Mode0", "// Code generated by tool; DO NOT EDIT.\n\npackage p\n", 0)
	checkGen("missingPeriod", "// Code generated by tool; DO NOT EDIT\n\npackage p\n", parser.ParseComments)
	checkGen("afterPackage", "package p\n// Code generated by tool; DO NOT EDIT.\n", parser.ParseComments)
	badFmt, errFmt := format.Source([]byte("package p\nfunc broken( {\n"))
	fmt.Printf("format.Source(broken): len=%d err=%v\n", len(badFmt), errFmt)

	fmt.Println("\n=== 4. HTTP ROUNDTRIPPER, HTTPTRACE & REVERSEPROXY ===")
	// Backend captures headers it receives
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "host=%s xff=%q auth=%q clientAuth=%q",
			r.Host, r.Header.Get("X-Forwarded-For"), r.Header.Get("X-Internal-Auth"), r.Header.Get("X-Client-Auth"))
	}))
	defer backend.Close()
	backendURL, _ := url.Parse(backend.URL)

	// 4a. Rewrite-based proxy defeats Connection header stripping and XFF spoofing
	rewriteProxy := &httputil.ReverseProxy{
		Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(backendURL)
			r.SetXForwarded()
			r.Out.Header.Set("X-Internal-Auth", "trusted")
		},
	}
	gwRewrite := httptest.NewServer(rewriteProxy)
	defer gwRewrite.Close()

	// 4b. Legacy Director proxy (deprecated Go 1.26) is vulnerable to Connection stripping & XFF spoofing
	directorProxy := &httputil.ReverseProxy{
		Director: func(r *http.Request) {
			r.URL.Scheme = backendURL.Scheme
			r.URL.Host = backendURL.Host
			r.Host = backendURL.Host
			r.Header.Set("X-Internal-Auth", "trusted")
		},
	}
	gwDirector := httptest.NewServer(directorProxy)
	defer gwDirector.Close()

	sendHostile := func(target string) string {
		req, _ := http.NewRequest("GET", target, nil)
		req.Header.Set("X-Forwarded-For", "1.2.3.4")
		req.Header.Set("Connection", "X-Internal-Auth")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			return "ERR: " + err.Error()
		}
		defer resp.Body.Close()
		b, _ := io.ReadAll(resp.Body)
		return fmt.Sprintf("status=%d body=%s", resp.StatusCode, b)
	}
	fmt.Printf("ReverseProxy(Rewrite)  hostile req -> %s\n", sendHostile(gwRewrite.URL))
	fmt.Printf("ReverseProxy(Director) hostile req -> %s\n", sendHostile(gwDirector.URL))

	// 4c. Both Director and Rewrite set -> ServeHTTP does not panic: it logs
	// "ReverseProxy must have exactly one of Director or Rewrite set" and the
	// default ErrorHandler answers 502 (observed in out/run.txt).
	bothProxy := &httputil.ReverseProxy{
		Rewrite:  func(r *httputil.ProxyRequest) { r.SetURL(backendURL) },
		Director: func(r *http.Request) {},
	}
	rec := httptest.NewRecorder()
	reqBoth := httptest.NewRequest("GET", "http://example.test/", nil)
	var bothPanic any
	func() {
		defer func() { bothPanic = recover() }()
		bothProxy.ServeHTTP(rec, reqBoth)
	}()
	fmt.Printf("ReverseProxy(both Rewrite+Director): panic=%v status=%d\n", bothPanic, rec.Code)

	// 4d. RoundTripper + composed httptrace
	client := &http.Client{
		Transport: &authRT{
			base:  http.DefaultTransport.(*http.Transport).Clone(),
			token: "rt-ok",
		},
	}
	var order []string
	var reused []bool
	ctx := httptrace.WithClientTrace(context.Background(), &httptrace.ClientTrace{
		GotConn: func(info httptrace.GotConnInfo) {
			order = append(order, "parent")
			reused = append(reused, info.Reused)
		},
	})
	ctx = httptrace.WithClientTrace(ctx, &httptrace.ClientTrace{
		GotConn: func(info httptrace.GotConnInfo) {
			order = append(order, "child")
		},
	})
	for i := 0; i < 2; i++ {
		req, _ := http.NewRequestWithContext(ctx, "GET", backend.URL, nil)
		resp, _ := client.Do(req)
		body, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		if i == 0 {
			fmt.Printf("RoundTripper req0 origHeader=%q backendSaw=%s\n", req.Header.Get("X-Client-Auth"), body)
		}
	}
	fmt.Printf("httptrace composed order=%v reused=%v\n", order, reused)

	var nilTracePanic any
	func() {
		defer func() { nilTracePanic = recover() }()
		_ = httptrace.WithClientTrace(context.Background(), nil)
	}()
	fmt.Printf("httptrace.WithClientTrace(ctx, nil) panic=%v\n", nilTracePanic)

	fmt.Println("\n=== 5. GO:EMBED DEFAULT VS ALL: ===")
	fmt.Printf("embed assets     -> %v\n", listFS(assetsDefault))
	fmt.Printf("embed all:assets -> %v\n", listFS(assetsAll))
}
