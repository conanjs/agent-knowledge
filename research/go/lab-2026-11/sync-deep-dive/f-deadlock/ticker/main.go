// Example (f2): the same ABBA deadlock, plus one goroutine that waits on a time.Ticker.
// The pending timer keeps the runtime from reporting the deadlock: the program hangs.
// Run: go build -o /root/prog . && timeout -s QUIT 3 /root/prog
package main

import (
	"fmt"
	"sync"
	"time"
)

var a, b sync.Mutex

func main() {
	go func() { // a background ticker, as in many services
		t := time.NewTicker(time.Second)
		for range t.C {
		}
	}()
	var wg, ready sync.WaitGroup
	ready.Add(2)
	wg.Go(func() {
		a.Lock()
		ready.Done()
		ready.Wait()
		b.Lock()
		b.Unlock()
		a.Unlock()
	})
	wg.Go(func() {
		b.Lock()
		ready.Done()
		ready.Wait()
		a.Lock()
		a.Unlock()
		b.Unlock()
	})
	wg.Wait()
	fmt.Println("done")
}
