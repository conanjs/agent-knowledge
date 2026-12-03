// Lock-order deadlock variants (review re-run of synchronization-deep-dive.md §4.6).
package main

import (
	"fmt"
	"net"
	"net/http"
	"os"
	"runtime/pprof"
	"sync"
	"time"
)

var ga, gb sync.Mutex

func main() {
	mode := os.Args[1]
	var a, b *sync.Mutex
	if mode == "leakglobal" {
		a, b = &ga, &gb
	} else {
		a, b = new(sync.Mutex), new(sync.Mutex)
	}
	var wg sync.WaitGroup
	if mode == "ordered" {
		const n = 100000
		for range 2 {
			wg.Go(func() {
				for range n {
					a.Lock()
					b.Lock()
					b.Unlock()
					a.Unlock()
				}
			})
		}
		wg.Wait()
		fmt.Printf("done: %d a-then-b acquisitions, no deadlock\n", 2*n)
		return
	}
	switch mode {
	case "ticker", "leak", "leakglobal":
		go func() {
			t := time.NewTicker(10 * time.Millisecond)
			for range t.C {
			}
		}()
	case "http":
		ln, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			panic(err)
		}
		go http.Serve(ln, nil)
	}
	if mode == "leak" || mode == "leakglobal" {
		go func() {
			time.Sleep(time.Second)
			p := pprof.Lookup("goroutineleak")
			if p == nil {
				fmt.Println("no goroutineleak profile")
				os.Exit(3)
			}
			p.WriteTo(os.Stdout, 1)
			os.Exit(0)
		}()
	}
	wg.Go(func() {
		for {
			a.Lock()
			b.Lock()
			b.Unlock()
			a.Unlock()
		}
	})
	wg.Go(func() {
		for {
			b.Lock()
			a.Lock()
			a.Unlock()
			b.Unlock()
		}
	})
	wg.Wait()
}
