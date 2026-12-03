// Example (e): a lock held across a slow call (here a 2 ms sleep that stands
// for disk or network I/O) against copying the data out and unlocking first.
// 8 goroutines x 25 operations each. Run: go run .
package main

import (
	"fmt"
	"runtime"
	"sync"
	"time"
)

var (
	mu    sync.Mutex
	cache = map[string]string{"user:42": "Ada"}
)

func slowIO(v string) { time.Sleep(2 * time.Millisecond); _ = v }

func run(holdAcrossIO bool) time.Duration {
	var wg sync.WaitGroup
	start := time.Now()
	for range 8 {
		wg.Go(func() {
			for range 25 {
				if holdAcrossIO {
					mu.Lock()
					v := cache["user:42"]
					slowIO(v) // the lock is held for the whole call
					mu.Unlock()
				} else {
					mu.Lock()
					v := cache["user:42"] // copy what is needed
					mu.Unlock()
					slowIO(v) // the call runs without the lock
				}
			}
		})
	}
	wg.Wait()
	return time.Since(start)
}

func main() {
	fmt.Println("GOMAXPROCS", runtime.GOMAXPROCS(0), runtime.Version())
	for i := 1; i <= 5; i++ {
		hold := run(true)
		copyOut := run(false)
		fmt.Printf("run %d: lock held across I/O %v (%.0f ops/s) | copy then unlock %v (%.0f ops/s) | ratio %.1fx\n",
			i, hold.Round(time.Millisecond), 200/hold.Seconds(),
			copyOut.Round(time.Millisecond), 200/copyOut.Seconds(), hold.Seconds()/copyOut.Seconds())
	}
}
