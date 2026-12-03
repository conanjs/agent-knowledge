// GB-O5: what a public listener serves when it uses http.DefaultServeMux in a program that
// imports net/http/pprof and expvar, against its own ServeMux plus a localhost admin listener.
// Run as: app -db-password=s3cr3t
package main

import (
	"expvar"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/pprof"
	"strings"
	"time"
)

var _ = flag.String("db-password", "", "a secret passed on the command line")

func serve(addr string, h http.Handler) string {
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		panic(err)
	}
	go (&http.Server{Handler: h, ReadHeaderTimeout: 5 * time.Second}).Serve(ln)
	return "http://" + ln.Addr().String()
}

func probe(name, base string) {
	for _, p := range []string{"/hello", "/debug/pprof/", "/debug/pprof/cmdline", "/debug/pprof/goroutine?debug=1", "/debug/vars"} {
		resp, err := http.Get(base + p)
		if err != nil {
			fmt.Printf("%-28s %-32s error %v\n", name, p, err)
			continue
		}
		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		first := strings.ReplaceAll(strings.SplitN(strings.TrimSpace(string(b)), "\n", 2)[0], "\x00", " ")
		if strings.Contains(string(b), "s3cr3t") {
			first += "   <-- contains the secret s3cr3t"
		}
		if len(first) > 70 {
			first = first[:70] + "…"
		}
		fmt.Printf("%-28s %-32s %d %s\n", name, p, resp.StatusCode, first)
	}
}

func main() {
	flag.Parse()
	hello := func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "hello") }

	// 1. Public listener on DefaultServeMux (handler nil).
	http.HandleFunc("/hello", hello)
	probe("public, DefaultServeMux", serve("0.0.0.0:0", nil))

	// 2. Public listener on its own mux.
	public := http.NewServeMux()
	public.HandleFunc("/hello", hello)
	probe("public, own ServeMux", serve("0.0.0.0:0", public))

	// 3. Admin listener on localhost, with the debug handlers registered explicitly.
	admin := http.NewServeMux()
	admin.HandleFunc("/debug/pprof/", pprof.Index)
	admin.HandleFunc("/debug/pprof/cmdline", pprof.Cmdline)
	admin.HandleFunc("/debug/pprof/profile", pprof.Profile)
	admin.HandleFunc("/debug/pprof/symbol", pprof.Symbol)
	admin.HandleFunc("/debug/pprof/trace", pprof.Trace)
	admin.Handle("/debug/vars", expvar.Handler())
	probe("admin, 127.0.0.1 only", serve("127.0.0.1:0", admin))
}
