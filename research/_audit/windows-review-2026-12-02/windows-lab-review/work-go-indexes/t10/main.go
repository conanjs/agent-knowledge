package main

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/http/httptrace"
	"strings"
)

func main() {
	body := strings.Repeat("x", 10<<10)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, body)
	}))
	defer srv.Close()

	for _, mode := range []string{"close unread", "drain to EOF"} {
		client := &http.Client{Transport: &http.Transport{}}
		newConns := 0
		for i := 0; i < 20; i++ {
			trace := &httptrace.ClientTrace{GotConn: func(info httptrace.GotConnInfo) {
				if !info.Reused {
					newConns++
				}
			}}
			req, _ := http.NewRequest("GET", srv.URL, nil)
			req = req.WithContext(httptrace.WithClientTrace(req.Context(), trace))
			resp, err := client.Do(req)
			if err != nil {
				panic(err)
			}
			if mode == "drain to EOF" {
				io.Copy(io.Discard, resp.Body)
			}
			resp.Body.Close()
		}
		fmt.Printf("10 KiB body, %s: 20 GETs, %d new connections\n", mode, newConns)
	}
}
