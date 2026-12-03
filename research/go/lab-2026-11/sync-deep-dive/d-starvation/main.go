// Example (d): how long does one waiter wait for a lock that another goroutine
// re-takes in a tight loop, and how many times does that other goroutine take the
// lock while the waiter waits (barging)? sync.Mutex (starvation mode after 1 ms),
// a channel used as a lock (first-in, first-out hand-off) and a compare-and-swap
// spin lock (no queue, no hand-off).
// Run: go run .   (GOMAXPROCS = 8, the container default)
package main

import (
	"fmt"
	"runtime"
	"slices"
	"sync"
	"sync/atomic"
	"time"
)

type locker interface {
	Lock()
	Unlock()
}

type chanLock chan struct{}

func (c chanLock) Lock()   { c <- struct{}{} }
func (c chanLock) Unlock() { <-c }

type spinLock struct{ v atomic.Bool }

func (s *spinLock) Lock() {
	for !s.v.CompareAndSwap(false, true) {
		runtime.Gosched()
	}
}
func (s *spinLock) Unlock() { s.v.Store(false) }

func run(name string, l locker, samples int) {
	var stop atomic.Bool
	var hogOps atomic.Int64
	shared := 0
	var wg sync.WaitGroup
	wg.Go(func() { // the hog: re-locks as soon as it unlocks
		for !stop.Load() {
			l.Lock()
			for range 50 {
				shared++
			}
			l.Unlock()
			hogOps.Add(1)
		}
	})
	time.Sleep(10 * time.Millisecond)
	waits := make([]time.Duration, 0, samples)
	barges := make([]int64, 0, samples)
	start := time.Now()
	startOps := hogOps.Load()
	for range samples {
		before := hogOps.Load()
		t0 := time.Now()
		l.Lock()
		w := time.Since(t0)
		k := hogOps.Load() - before // hog acquisitions completed while we waited
		shared++
		l.Unlock()
		waits = append(waits, w)
		barges = append(barges, k)
		time.Sleep(100 * time.Microsecond)
	}
	elapsed := time.Since(start)
	ops := hogOps.Load() - startOps
	stop.Store(true)
	wg.Wait()

	slices.Sort(waits)
	slices.Sort(barges)
	pw := func(p float64) time.Duration { return waits[int(p*float64(len(waits)-1))] }
	pb := func(p float64) int64 { return barges[int(p*float64(len(barges)-1))] }
	over := 0
	for _, w := range waits {
		if w > 2*time.Millisecond {
			over++
		}
	}
	fmt.Printf("%-9s wait p50=%v p99=%v max=%v (>2ms: %d of %d) | hog locks while waiting p50=%d p99=%d max=%d | hog %.1f M locks/s\n",
		name, pw(0.50).Round(time.Microsecond), pw(0.99).Round(time.Microsecond), waits[len(waits)-1].Round(time.Microsecond),
		over, len(waits), pb(0.50), pb(0.99), barges[len(barges)-1], float64(ops)/elapsed.Seconds()/1e6)
}

func main() {
	fmt.Println("GOMAXPROCS", runtime.GOMAXPROCS(0), runtime.Version())
	for round := 1; round <= 3; round++ {
		fmt.Println("round", round)
		run("mutex", &sync.Mutex{}, 2000)
		run("chan-lock", make(chanLock, 1), 2000)
		run("spin-lock", &spinLock{}, 2000)
	}
}
