// The state that a traceback shows for a goroutine parked in each primitive.
// Parks one goroutine per primitive, then prints the header line of every
// goroutine from runtime.Stack(all=true) and its first function. Run: go run .
package main

import (
	"fmt"
	"runtime"
	"strings"
	"sync"
	"time"
)

func main() {
	var mu sync.Mutex
	mu.Lock()
	go func() { mu.Lock() }() // 1

	var rw sync.RWMutex
	rw.Lock()
	go func() { rw.RLock() }() // 2

	var rw2 sync.RWMutex
	rw2.RLock()
	go func() { rw2.Lock() }() // 3

	var wg sync.WaitGroup
	wg.Add(1)
	go func() { wg.Wait() }() // 4

	var cmu sync.Mutex
	c := sync.NewCond(&cmu)
	go func() { cmu.Lock(); c.Wait() }() // 5

	ch := make(chan int)
	go func() { ch <- 1 }() // 6
	ch2 := make(chan int)
	go func() { <-ch2 }()                              // 7
	go func() { select { case <-ch2: case <-ch2: } }() // 8
	var nilch chan int
	go func() { <-nilch }()   // 9
	go func() { select {} }() // 10

	var once sync.Once
	go once.Do(func() { time.Sleep(time.Hour) }) // 11: f runs (sleep)
	time.Sleep(10 * time.Millisecond)
	go once.Do(func() {}) // 12: waits for the first Do

	time.Sleep(100 * time.Millisecond)
	buf := make([]byte, 1<<20)
	n := runtime.Stack(buf, true)
	blocks := strings.Split(string(buf[:n]), "\n\n")
	fmt.Println(runtime.Version())
	for _, g := range blocks[1:] { // skip main's own (running) stack
		lines := strings.Split(g, "\n")
		fn := ""
		for _, l := range lines[1:] {
			if !strings.HasPrefix(l, "\t") && !strings.HasPrefix(l, "runtime.") && !strings.HasPrefix(l, "internal/") {
				fn = l
				break
			}
		}
		fmt.Printf("%-45s first non-runtime frame: %s\n", lines[0], fn)
	}
}
