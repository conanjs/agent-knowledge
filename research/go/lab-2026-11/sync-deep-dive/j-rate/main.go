// Example (j): limit work to 100 per second with a time.Ticker and with
// golang.org/x/time/rate (v0.16.0, rate 100/s, burst 10). Run: go run .
package main

import (
	"context"
	"fmt"
	"time"

	"golang.org/x/time/rate"
)

func ms(d time.Duration) string { return fmt.Sprintf("%dms", d.Round(time.Millisecond).Milliseconds()) }

func main() {
	// A. 50 requests arrive at once.
	start := time.Now()
	t := time.NewTicker(10 * time.Millisecond)
	var first []string
	for i := range 50 {
		<-t.C
		if i < 3 {
			first = append(first, ms(time.Since(start)))
		}
	}
	t.Stop()
	fmt.Printf("A ticker 10ms:        first three served at %v, all 50 done at %s\n", first, ms(time.Since(start)))

	lim := rate.NewLimiter(100, 10)
	start = time.Now()
	first = nil
	var at10, at11 string
	for i := range 50 {
		if err := lim.Wait(context.Background()); err != nil {
			panic(err)
		}
		if i < 3 {
			first = append(first, ms(time.Since(start)))
		}
		if i == 9 {
			at10 = ms(time.Since(start))
		}
		if i == 10 {
			at11 = ms(time.Since(start))
		}
	}
	fmt.Printf("A rate 100/s burst 10: first three served at %v, 10th at %s, 11th at %s, all 50 done at %s\n",
		first, at10, at11, ms(time.Since(start)))

	// B. 1000 calls to Allow at the same moment.
	lim = rate.NewLimiter(100, 10)
	allowed := 0
	for range 1000 {
		if lim.Allow() {
			allowed++
		}
	}
	fmt.Printf("B Allow x1000 at once: %d allowed\n", allowed)

	// C. Wait with a deadline shorter than the wait it would need.
	lim = rate.NewLimiter(10, 1)
	lim.Allow() // use the only token
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	start = time.Now()
	err := lim.Wait(ctx)
	cancel()
	fmt.Printf("C Wait, 50ms deadline, 100ms needed: err=%q after %s\n", err, ms(time.Since(start)))

	// D. A slow consumer: the ticker drops ticks, it never catches up.
	t = time.NewTicker(10 * time.Millisecond)
	start = time.Now()
	ticks := 0
	for time.Since(start) < 500*time.Millisecond {
		<-t.C
		ticks++
		time.Sleep(25 * time.Millisecond) // work slower than the tick period
	}
	t.Stop()
	fmt.Printf("D ticker 10ms, 25ms of work per tick, 500ms: %d ticks received (50 would be 100/s)\n", ticks)

	// E. After 100ms idle: how many requests pass at once?
	t = time.NewTicker(10 * time.Millisecond)
	lim = rate.NewLimiter(100, 10)
	for range 10 { // drain the burst first
		lim.Allow()
	}
	time.Sleep(100 * time.Millisecond)
	start = time.Now()
	tickerAtOnce := 0
	for range 20 {
		select {
		case <-t.C:
			tickerAtOnce++
		default:
		}
	}
	t.Stop()
	limiterAtOnce := 0
	for range 20 {
		if lim.Allow() {
			limiterAtOnce++
		}
	}
	fmt.Printf("E after 100ms idle, 20 immediate tries: ticker passed %d, limiter passed %d (burst 10)\n", tickerAtOnce, limiterAtOnce)
}
