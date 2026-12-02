package main

import (
	"expvar"
	"fmt"
	"net"
	"net/http"
	_ "net/http/pprof" // registers /debug/pprof/ on DefaultServeMux
	"os"
	"time"
)

// N10: what `curl -s` prints for the debug paths on an own ServeMux (public)
// and on DefaultServeMux. Writes both addresses to the file named by os.Args[1].
func main() {
	_ = expvar.Get("cmdline") // expvar registers /debug/vars on DefaultServeMux
	public := http.NewServeMux()
	public.HandleFunc("GET /orders/{id}", func(w http.ResponseWriter, r *http.Request) { fmt.Fprintln(w, "order", r.PathValue("id")) })
	l1, _ := net.Listen("tcp", "127.0.0.1:0")
	l2, _ := net.Listen("tcp", "127.0.0.1:0")
	go http.Serve(l1, public)
	go http.Serve(l2, nil)
	os.WriteFile(os.Args[1], []byte(l1.Addr().String()+" "+l2.Addr().String()), 0o644)
	time.Sleep(20 * time.Second)
}
