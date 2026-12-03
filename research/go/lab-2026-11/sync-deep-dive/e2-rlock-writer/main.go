// Example (e2): a read lock held across a slow call, while a writer waits.
// Reader A holds RLock for 100 ms; a writer calls Lock at 10 ms;
// reader B calls RLock at 20 ms and waits behind the writer.
// The same without the writer, for comparison. Run: go run .
package main

import (
	"fmt"
	"sync"
	"time"
)

func scenario(withWriter bool) (bWait time.Duration) {
	var rw sync.RWMutex
	var wg sync.WaitGroup
	start := time.Now()
	wg.Go(func() { // reader A
		rw.RLock()
		time.Sleep(100 * time.Millisecond) // slow call under the read lock
		rw.RUnlock()
	})
	if withWriter {
		wg.Go(func() {
			time.Sleep(10 * time.Millisecond)
			rw.Lock()
			time.Sleep(1 * time.Millisecond)
			rw.Unlock()
		})
	}
	wg.Go(func() { // reader B
		time.Sleep(20 * time.Millisecond)
		t0 := time.Now()
		rw.RLock()
		bWait = time.Since(t0)
		rw.RUnlock()
	})
	wg.Wait()
	_ = start
	return bWait
}

func main() {
	for i := 1; i <= 3; i++ {
		fmt.Printf("run %d: reader B waited %v with a pending writer, %v without one\n",
			i, scenario(true).Round(time.Millisecond), scenario(false).Round(time.Microsecond))
	}
}
