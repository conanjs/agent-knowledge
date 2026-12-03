// A lock held across a 2 ms call (review re-run of deep dive §4.5).
package main

import (
	"fmt"
	"sync"
	"time"
)

func run(hold bool) time.Duration {
	var mu sync.Mutex
	shared := 1
	var wg sync.WaitGroup
	start := time.Now()
	for range 8 {
		wg.Go(func() {
			for range 25 {
				mu.Lock()
				v := shared
				if hold {
					time.Sleep(2 * time.Millisecond)
					_ = v
					mu.Unlock()
					continue
				}
				mu.Unlock()
				time.Sleep(2 * time.Millisecond)
				_ = v
			}
		})
	}
	wg.Wait()
	return time.Since(start)
}

func main() {
	for range 3 {
		h, r := run(true), run(false)
		fmt.Printf("held %v, released %v, ratio %.1f\n", h.Round(time.Millisecond), r.Round(time.Millisecond), float64(h)/float64(r))
	}
}
