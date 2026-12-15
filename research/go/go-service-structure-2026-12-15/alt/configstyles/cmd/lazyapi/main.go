// Command lazyapi starts without checking any configuration.
package main

import (
	"fmt"
	"net"
	"net/http"

	"example.com/configstyles/lazy"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) { fmt.Fprintln(w, "ok") })
	mux.HandleFunc("POST /pay", lazy.PayHandler)
	ln, err := net.Listen("tcp", "127.0.0.1:8099")
	if err != nil {
		panic(err)
	}
	fmt.Println("lazyapi listening on", ln.Addr())
	http.Serve(ln, mux)
}
