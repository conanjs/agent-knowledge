// Compile check of the code blocks in security.md and services-and-operations.md,
// wrapped in functions with the variables they assume.
package main

import (
	"context"
	crand "crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"errors"
	"expvar"
	"fmt"
	"io"
	"log/slog"
	"math/rand/v2"
	"net/http"
	"net/http/pprof"
	"os"
	"path/filepath"
	"runtime/debug"
	"sync/atomic"
	"time"

	"archive/zip"

	"golang.org/x/crypto/argon2"
)

var _ = crand.Read

func gbx2(pw []byte) []byte {
	salt := make([]byte, 16)
	crand.Read(salt)                                 // crypto/rand
	key := argon2.IDKey(pw, salt, 2, 19*1024, 1, 32) // t=2, m=19 MiB, p=1, OWASP minimum
	return key
}

func gbx4(internalCAPEM []byte) *http.Transport {
	pool, _ := x509.SystemCertPool() // or x509.NewCertPool() for the internal CA only
	pool.AppendCertsFromPEM(internalCAPEM)
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.TLSClientConfig = &tls.Config{RootCAs: pool}
	return tr
}

func gbx7(w http.ResponseWriter, r *http.Request) {
	var req map[string]any
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			http.Error(w, "request body too large", http.StatusRequestEntityTooLarge)
			return
		}
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
}

func gbx8(mux *http.ServeMux) *http.Server {
	cop := http.NewCrossOriginProtection()
	cop.AddTrustedOrigin("https://admin.example.com") // must be explicit
	cop.AddInsecureBypassPattern("POST /webhook")      // server-to-server callers
	srv := &http.Server{Handler: cop.Handler(mux)}
	return srv
}

func gbx9(dest string, zr *zip.Reader) error {
	root, err := os.OpenRoot(dest)
	if err != nil {
		return err
	}
	for _, f := range zr.File {
		if !filepath.IsLocal(f.Name) {
			return fmt.Errorf("unsafe path %q", f.Name)
		}
		out, err := root.Create(f.Name)
		if err != nil {
			return err
		}
		out.Close()
	}
	return nil
}

func newTransport() *http.Transport {
	t := http.DefaultTransport.(*http.Transport).Clone()
	t.MaxIdleConnsPerHost = 32
	return t
}

var api = &http.Client{
	Timeout:   5 * time.Second,
	Transport: newTransport(), // built once at start-up
}

func gbo2(resp *http.Response, maxDrain int64) {
	defer func() {
		io.Copy(io.Discard, io.LimitReader(resp.Body, maxDrain)) // maxDrain ≥ the bodies you expect
		resp.Body.Close()
	}()
}

func getOrder(w http.ResponseWriter, r *http.Request) {}

func gbo5() {
	public := http.NewServeMux()
	public.HandleFunc("GET /orders/{id}", getOrder)
	go http.ListenAndServe(":8080", public)

	admin := http.NewServeMux()
	admin.HandleFunc("/debug/pprof/", pprof.Index) // plus Cmdline, Profile, Symbol, Trace
	admin.Handle("/debug/vars", expvar.Handler())
	go http.ListenAndServe("127.0.0.1:6060", admin)
}

func gbo6(mux *http.ServeMux) {
	var ready atomic.Bool
	mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if !ready.Load() {
			http.Error(w, "shutting down", 503)
			return
		}
		w.WriteHeader(200)
	})
}

const (
	maxDelay  = 200 * time.Millisecond
	baseDelay = 20 * time.Millisecond
)

func backoff(attempt int) time.Duration { // "full jitter"
	return rand.N(min(maxDelay, baseDelay<<attempt))
}

func gbo9(logger *slog.Logger) {
	if bi, ok := debug.ReadBuildInfo(); ok {
		settings := map[string]string{}
		for _, s := range bi.Settings {
			settings[s.Key] = s.Value
		}
		logger.Info("build", "version", bi.Main.Version, "go", bi.GoVersion,
			"revision", settings["vcs.revision"], "modified", settings["vcs.modified"])
	}
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int)        { r.status = code; r.ResponseWriter.WriteHeader(code) }
func (r *statusRecorder) Unwrap() http.ResponseWriter { return r.ResponseWriter }

func main() {
	_ = context.Background
	for i := range 6 {
		fmt.Println("backoff", i, backoff(i))
	}
}
