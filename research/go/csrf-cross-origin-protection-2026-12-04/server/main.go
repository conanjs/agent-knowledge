// server runs the how-to's setup on :8080 so curl can send real requests.
package main

import (
	"io"
	"log"
	"net/http"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/x", func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "handler ran\n") })
	mux.HandleFunc("POST /hooks/{id}", func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "hook "+r.PathValue("id")+"\n") })
	cop := http.NewCrossOriginProtection()
	if err := cop.AddTrustedOrigin("https://partner.example"); err != nil {
		log.Fatal(err)
	}
	cop.AddInsecureBypassPattern("POST /hooks/{id}")
	log.Fatal(http.ListenAndServe("127.0.0.1:8080", cop.Handler(mux)))
}
