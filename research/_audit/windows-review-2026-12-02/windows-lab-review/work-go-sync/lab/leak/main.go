// Does the Go 1.27 goroutineleak profile report an ABBA deadlock? (review check of GB-C9 "Check it")
package main

import (
	"fmt"
	"os"
	"runtime/pprof"
	"sync"
	"time"
)

func chanLeak() {
	ch := make(chan int)
	go func() { <-ch }() // nobody else can reach ch
}

func abba() {
	a, b := new(sync.Mutex), new(sync.Mutex)
	go func() {
		for {
			a.Lock()
			b.Lock()
			b.Unlock()
			a.Unlock()
		}
	}()
	go func() {
		for {
			b.Lock()
			a.Lock()
			a.Unlock()
			b.Unlock()
		}
	}()
}

func main() {
	switch os.Args[1] {
	case "chan":
		chanLeak()
	case "abba":
		abba()
	case "mutex":
		m := new(sync.Mutex)
		m.Lock()
		go func() { m.Lock() }() // the only other reference to m is dropped by main
	}
	time.Sleep(500 * time.Millisecond)
	p := pprof.Lookup("goroutineleak")
	p.WriteTo(os.Stdout, 1)
	fmt.Println("---- goroutine states")
	pprof.Lookup("goroutine").WriteTo(os.Stdout, 1)
}
