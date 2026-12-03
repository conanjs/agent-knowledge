// time.Ticker against golang.org/x/time/rate (review re-run of synchronization-deep-dive.md §4.10).
package main

import (
	"context"
	"fmt"
	"time"

	"golang.org/x/time/rate"
)

func ms(d time.Duration) string { return fmt.Sprintf("%d ms", d.Milliseconds()) }

func main() {
	start := time.Now()
	t := time.NewTicker(10 * time.Millisecond)
	var starts []time.Duration
	for range 50 {
		<-t.C
		starts = append(starts, time.Since(start))
	}
	t.Stop()
	fmt.Printf("ticker, 50 requests: first three %s %s %s; all done %s\n", ms(starts[0]), ms(starts[1]), ms(starts[2]), ms(time.Since(start)))

	ctx := context.Background()
	lim := rate.NewLimiter(100, 10)
	start = time.Now()
	starts = starts[:0]
	for range 50 {
		if err := lim.Wait(ctx); err != nil {
			panic(err)
		}
		starts = append(starts, time.Since(start))
	}
	fmt.Printf("limiter, 50 requests: first three %s %s %s; 11th %s; all done %s\n", ms(starts[0]), ms(starts[1]), ms(starts[2]), ms(starts[10]), ms(time.Since(start)))

	lim = rate.NewLimiter(100, 10)
	allowed := 0
	for range 1000 {
		if lim.Allow() {
			allowed++
		}
	}
	fmt.Printf("1000 Allow calls at once: %d allowed\n", allowed)

	lim = rate.NewLimiter(10, 1) // one token per 100 ms
	lim.Allow()                  // spend the only token
	ctx2, cancel := context.WithTimeout(ctx, 50*time.Millisecond)
	s := time.Now()
	err := lim.Wait(ctx2)
	cancel()
	fmt.Printf("Wait with a 50 ms deadline when 100 ms is needed: err=%q after %v\n", err, time.Since(s).Round(time.Microsecond))

	t = time.NewTicker(10 * time.Millisecond)
	deadline := time.Now().Add(500 * time.Millisecond)
	ticks := 0
	for time.Now().Before(deadline) {
		<-t.C
		ticks++
		time.Sleep(25 * time.Millisecond)
	}
	t.Stop()
	fmt.Printf("ticker, 25 ms of work per 10 ms tick, for 500 ms: %d ticks\n", ticks)

	t = time.NewTicker(10 * time.Millisecond)
	lim = rate.NewLimiter(100, 10)
	for range 10 {
		lim.Allow()
	}
	time.Sleep(100 * time.Millisecond)
	passedT, passedL := 0, 0
	for range 20 {
		select {
		case <-t.C:
			passedT++
		default:
		}
	}
	for range 20 {
		if lim.Allow() {
			passedL++
		}
	}
	t.Stop()
	fmt.Printf("after 100 ms idle, 20 immediate tries: ticker %d passed, limiter %d passed\n", passedT, passedL)
}
