// GB-O1: one shared http.Client against a Client or a Transport per request.
// 100 sequential GETs per variant; the server counts the TCP connections it accepted.
package main

import (
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"runtime"
	"sync/atomic"
	"time"
)

type counter struct{ opened, closed atomic.Int64 }

func newServer(c *counter) *httptest.Server {
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, "ok")
	}))
	srv.Config.ConnState = func(_ net.Conn, s http.ConnState) {
		switch s {
		case http.StateNew:
			c.opened.Add(1)
		case http.StateClosed, http.StateHijacked:
			c.closed.Add(1)
		}
	}
	srv.Start()
	return srv
}

func get(client *http.Client, url string) {
	resp, err := client.Get(url)
	if err != nil {
		panic(err)
	}
	io.Copy(io.Discard, resp.Body)
	resp.Body.Close()
}

func run(name string, makeClient func() *http.Client) {
	var c counter
	srv := newServer(&c)
	defer func() { srv.Close(); time.Sleep(500 * time.Millisecond) }() // let closed connections' goroutines exit
	before := runtime.NumGoroutine()
	shared := makeClient()
	for range 100 {
		client := shared
		if name != "shared client" {
			client = makeClient()
		}
		get(client, srv.URL)
	}
	time.Sleep(200 * time.Millisecond)
	fmt.Printf("%-40s connections opened=%3d still open after the loop=%3d goroutines added=%3d\n",
		name, c.opened.Load(), c.opened.Load()-c.closed.Load(), runtime.NumGoroutine()-before)
}

func main() {
	fmt.Println(runtimeVersion())
	run("shared client", func() *http.Client { return &http.Client{Timeout: 5 * time.Second} })
	run("new http.Client{} per request", func() *http.Client { return &http.Client{Timeout: 5 * time.Second} })
	run("new &http.Transport{} per request", func() *http.Client {
		return &http.Client{Timeout: 5 * time.Second, Transport: &http.Transport{}}
	})
	run("new DefaultTransport.Clone() per request", func() *http.Client {
		return &http.Client{Timeout: 5 * time.Second, Transport: http.DefaultTransport.(*http.Transport).Clone()}
	})
}

func runtimeVersion() string { return "go: " + runtime.Version() }
