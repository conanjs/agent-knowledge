// GB-O4: fan-out of 50 concurrent requests to one host, 5 rounds, with the default
// MaxIdleConnsPerHost (2) and with it raised to 50. The server counts accepted connections;
// TIME-WAIT sockets are counted from /proc/net/tcp (state 06) after the rounds.
package main

import (
	"bufio"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

func timeWait() int {
	n := 0
	for _, f := range []string{"/proc/net/tcp", "/proc/net/tcp6"} {
		fh, err := os.Open(f)
		if err != nil {
			continue
		}
		sc := bufio.NewScanner(fh)
		for sc.Scan() {
			if fs := strings.Fields(sc.Text()); len(fs) > 3 && fs[3] == "06" {
				n++
			}
		}
		fh.Close()
	}
	return n
}

func run(perHost int) {
	var opened atomic.Int64
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(20 * time.Millisecond) // keep the 50 requests of a round in flight together
		io.WriteString(w, "ok")
	}))
	srv.Config.ConnState = func(_ net.Conn, s http.ConnState) {
		if s == http.StateNew {
			opened.Add(1)
		}
	}
	srv.Start()
	defer srv.Close()

	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.MaxIdleConnsPerHost = perHost // 0 means DefaultMaxIdleConnsPerHost (2)
	client := &http.Client{Transport: tr, Timeout: 5 * time.Second}
	tw0 := timeWait()
	var perRound []int64
	for range 5 {
		before := opened.Load()
		var wg sync.WaitGroup
		for range 50 {
			wg.Go(func() {
				resp, err := client.Get(srv.URL)
				if err != nil {
					panic(err)
				}
				io.Copy(io.Discard, resp.Body)
				resp.Body.Close()
			})
		}
		wg.Wait()
		perRound = append(perRound, opened.Load()-before)
	}
	time.Sleep(100 * time.Millisecond)
	fmt.Printf("MaxIdleConnsPerHost=%-2d connections per round=%v total=%d TIME-WAIT sockets added=%d\n",
		perHost, perRound, opened.Load(), timeWait()-tw0)
	tr.CloseIdleConnections()
}

func main() {
	run(0)
	time.Sleep(200 * time.Millisecond)
	run(50)
}
