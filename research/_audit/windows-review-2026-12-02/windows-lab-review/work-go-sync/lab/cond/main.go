// close(ch) against sync.Cond (review re-run of synchronization-deep-dive.md §4.7).
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

func closeEvent() {
	ready := make(chan struct{})
	var woken atomic.Int64
	var wg sync.WaitGroup
	for range 1000 {
		wg.Go(func() { <-ready; woken.Add(1) })
	}
	time.Sleep(50 * time.Millisecond)
	close(ready)
	wg.Wait()
	start := time.Now()
	<-ready
	fmt.Printf("close: woken %d of 1000; late waiter returned after %v\n", woken.Load(), time.Since(start))
}

func condFor() {
	var mu sync.Mutex
	c := sync.NewCond(&mu)
	done := false
	var woken atomic.Int64
	var wg sync.WaitGroup
	for range 1000 {
		wg.Go(func() {
			mu.Lock()
			for !done {
				c.Wait()
			}
			mu.Unlock()
			woken.Add(1)
		})
	}
	time.Sleep(50 * time.Millisecond)
	mu.Lock()
	done = true
	c.Broadcast()
	mu.Unlock()
	wg.Wait()
	start := time.Now()
	mu.Lock()
	for !done {
		c.Wait()
	}
	mu.Unlock()
	fmt.Printf("broadcast+for: woken %d of 1000; late waiter returned after %v\n", woken.Load(), time.Since(start))
}

func condBare() {
	var mu sync.Mutex
	c := sync.NewCond(&mu)
	mu.Lock()
	c.Broadcast()
	mu.Unlock()
	returned := make(chan struct{})
	go func() { mu.Lock(); c.Wait(); mu.Unlock(); close(returned) }()
	select {
	case <-returned:
		fmt.Println("broadcast+bare Wait: late waiter returned")
	case <-time.After(200 * time.Millisecond):
		fmt.Println("broadcast+bare Wait: late waiter still blocked after 200ms")
	}
}

func oneSend() {
	ch := make(chan struct{})
	var woken atomic.Int64
	for range 10 {
		go func() { <-ch; woken.Add(1) }()
	}
	time.Sleep(20 * time.Millisecond)
	ch <- struct{}{}
	time.Sleep(50 * time.Millisecond)
	fmt.Printf("one send: woken %d of 10\n", woken.Load())
}

type queue struct {
	mu    sync.Mutex
	c     *sync.Cond
	items []int
}

// queueTrial runs a bounded queue (capacity 64) whose Put broadcasts. It returns how many
// consumer wake-ups found the queue empty. With useFor=false a consumer waits with `if`;
// real code would then index items[0] and panic, so the wake-up is counted instead.
func queueTrial(useFor bool, pairs, total int) int64 {
	q := &queue{}
	q.c = sync.NewCond(&q.mu)
	var emptyWake, got atomic.Int64
	var stop atomic.Bool
	var pwg, cwg sync.WaitGroup
	per := total / pairs
	for range pairs {
		pwg.Go(func() {
			for i := range per {
				q.mu.Lock()
				for len(q.items) >= 64 {
					q.c.Wait()
				}
				q.items = append(q.items, i)
				q.c.Broadcast()
				q.mu.Unlock()
			}
		})
	}
	for range pairs {
		cwg.Go(func() {
			for {
				q.mu.Lock()
				if useFor {
					for len(q.items) == 0 && !stop.Load() {
						q.c.Wait()
					}
				} else if len(q.items) == 0 && !stop.Load() {
					q.c.Wait()
				}
				if len(q.items) == 0 {
					if stop.Load() {
						q.mu.Unlock()
						return
					}
					emptyWake.Add(1)
					q.mu.Unlock()
					continue
				}
				q.items = q.items[1:]
				q.c.Broadcast()
				q.mu.Unlock()
				got.Add(1)
			}
		})
	}
	pwg.Wait()
	for got.Load() < int64(per*pairs) {
		time.Sleep(time.Millisecond)
	}
	q.mu.Lock()
	stop.Store(true)
	q.c.Broadcast()
	q.mu.Unlock()
	cwg.Wait()
	return emptyWake.Load()
}

func main() {
	closeEvent()
	condFor()
	condBare()
	oneSend()
	for _, useFor := range []bool{false, true} {
		var counts []int64
		for range 5 {
			counts = append(counts, queueTrial(useFor, 4, 20000))
		}
		form := "if"
		if useFor {
			form = "for"
		}
		fmt.Printf("queue, consumers with %s, 4 producers + 4 consumers, 5 trials of 20000 items: empty wake-ups %v\n", form, counts)
	}
}
