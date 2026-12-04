package main

import "sync"

var (
	mu      sync.Mutex
	counter int
)

//go:noinline
func incDefer() {
	mu.Lock()
	defer mu.Unlock()
	counter++
}

//go:noinline
func incExplicit() {
	mu.Lock()
	counter++
	mu.Unlock()
}

func noop(p *int) { *p++ }

// One deferred call, written in a loop that runs once: the loop stops open coding.
//
//go:noinline
func deferInLoop(n int) (x int) {
	for range n {
		defer noop(&x)
	}
	return 0
}

//go:noinline
func deferOnce() (x int) {
	defer noop(&x)
	return 0
}
