// A reader arriving behind a waiting writer (review re-run of deep dive §3.2).
package main

import (
	"fmt"
	"sync"
	"time"
)

func trial(withWriter bool) time.Duration {
	var rw sync.RWMutex
	var wg sync.WaitGroup
	rw.RLock() // reader A holds the read lock for 100 ms
	wg.Go(func() { time.Sleep(100 * time.Millisecond); rw.RUnlock() })
	if withWriter {
		wg.Go(func() {
			time.Sleep(10 * time.Millisecond)
			rw.Lock() // waits for A
			rw.Unlock()
		})
	}
	time.Sleep(20 * time.Millisecond)
	start := time.Now()
	rw.RLock() // reader B
	waited := time.Since(start)
	rw.RUnlock()
	wg.Wait()
	return waited
}

func main() {
	for range 3 {
		fmt.Printf("reader B wait: with a pending writer %v, without %v\n",
			trial(true).Round(time.Microsecond), trial(false).Round(time.Microsecond))
	}
}
