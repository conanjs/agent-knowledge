// Example (g1): a one-shot event with close(ch) and with sync.Cond.Broadcast;
// a late waiter on each; a bare Cond.Wait without the condition loop; Signal-style send.
// Run: go run .
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

const n = 1000

func waitFor(ch <-chan struct{}, d time.Duration) string {
	select {
	case <-ch:
		return "returned"
	case <-time.After(d):
		return fmt.Sprintf("still blocked after %v", d)
	}
}

func main() {
	// 1. close(ready): every current waiter wakes, and any later receive returns at once.
	ready := make(chan struct{})
	var woke atomic.Int64
	var wg sync.WaitGroup
	for range n {
		wg.Go(func() { <-ready; woke.Add(1) })
	}
	time.Sleep(50 * time.Millisecond)
	close(ready)
	wg.Wait()
	fmt.Println("close: woken", woke.Load(), "of", n)
	late := make(chan struct{})
	go func() { <-ready; close(late) }()
	fmt.Println("close: late waiter", waitFor(late, 200*time.Millisecond))

	// 2. Cond.Broadcast with the condition checked in a loop.
	var mu sync.Mutex
	c := sync.NewCond(&mu)
	done := false
	var woke2 atomic.Int64
	for range n {
		wg.Go(func() {
			mu.Lock()
			for !done {
				c.Wait()
			}
			mu.Unlock()
			woke2.Add(1)
		})
	}
	time.Sleep(50 * time.Millisecond)
	mu.Lock()
	done = true
	mu.Unlock()
	c.Broadcast()
	wg.Wait()
	fmt.Println("broadcast: woken", woke2.Load(), "of", n)

	lateLoop := make(chan struct{})
	go func() {
		mu.Lock()
		for !done {
			c.Wait()
		}
		mu.Unlock()
		close(lateLoop)
	}()
	fmt.Println("broadcast: late waiter with the loop", waitFor(lateLoop, 200*time.Millisecond))
	lateBare := make(chan struct{})
	go func() {
		mu.Lock()
		c.Wait() // no condition check: the Broadcast already happened
		mu.Unlock()
		close(lateBare)
	}()
	fmt.Println("broadcast: late waiter with a bare Wait", waitFor(lateBare, 200*time.Millisecond))

	// 3. A send wakes exactly one waiter (the channel form of Signal).
	one := make(chan struct{})
	var woke3 atomic.Int64
	for range 10 {
		go func() { <-one; woke3.Add(1) }()
	}
	time.Sleep(50 * time.Millisecond)
	one <- struct{}{}
	time.Sleep(50 * time.Millisecond)
	fmt.Println("send: woken", woke3.Load(), "of 10")
}
