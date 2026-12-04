// Example (k2): which profile records which kind of waiting.
// Creates a known wait on each primitive with both profiles on, then prints,
// per primitive, whether its frames appear in the block and the mutex profile.
// Run: go run .
package main

import (
	"bytes"
	"fmt"
	"runtime"
	"runtime/pprof"
	"strings"
	"sync"
	"time"
)

const hold = 20 * time.Millisecond

func mutexWait() {
	var mu sync.Mutex
	mu.Lock()
	go func() { time.Sleep(hold); mu.Unlock() }()
	mu.Lock() // waits about 20 ms
	mu.Unlock()
}

func rwmutexWait() {
	var rw sync.RWMutex
	rw.Lock()
	go func() { time.Sleep(hold); rw.Unlock() }()
	rw.RLock()
	rw.RUnlock()
}

func waitGroupWait() {
	var wg sync.WaitGroup
	wg.Go(func() { time.Sleep(hold) })
	wg.Wait()
}

func condWait() {
	var mu sync.Mutex
	c := sync.NewCond(&mu)
	ready := false
	go func() { time.Sleep(hold); mu.Lock(); ready = true; mu.Unlock(); c.Broadcast() }()
	mu.Lock()
	for !ready {
		c.Wait()
	}
	mu.Unlock()
}

func chanRecvWait() {
	ch := make(chan int)
	go func() { time.Sleep(hold); ch <- 1 }()
	<-ch
}

func selectWait() {
	a, b := make(chan int), make(chan int)
	go func() { time.Sleep(hold); b <- 1 }()
	select {
	case <-a:
	case <-b:
	}
}

func onceWait() {
	var once sync.Once
	go once.Do(func() { time.Sleep(hold) })
	time.Sleep(time.Millisecond)
	once.Do(func() {}) // waits for the first Do to finish
}

func main() {
	runtime.SetBlockProfileRate(1)
	runtime.SetMutexProfileFraction(1)
	mutexWait()
	rwmutexWait()
	waitGroupWait()
	condWait()
	chanRecvWait()
	selectWait()
	onceWait()

	var block, mutex bytes.Buffer
	pprof.Lookup("block").WriteTo(&block, 1)
	pprof.Lookup("mutex").WriteTo(&mutex, 1)
	fmt.Println(runtime.Version())
	fmt.Println("which goroutine's stack each profile recorded: waiter (the blocked call), releaser (the goroutine that unblocked it), or none")
	fmt.Printf("%-20s %-18s %-18s\n", "primitive", "block profile", "mutex profile")
	for _, fn := range []string{"main.mutexWait", "main.rwmutexWait", "main.waitGroupWait", "main.condWait",
		"main.chanRecvWait", "main.selectWait", "main.onceWait"} {
		fmt.Printf("%-20s %-18s %-18s\n", fn, who(block.String(), fn), who(mutex.String(), fn))
	}
	fmt.Println("--- block profile records that name main (count line and first frames, debug=1) ---")
	printHeads(block.String())
	fmt.Println("--- mutex profile records that name main (count line and first frames, debug=1) ---")
	printHeads(mutex.String())
}

// who reports whether fn's own frame (the waiter) or a closure started by fn (the releaser) is in profile p.
func who(p, fn string) string {
	waiter := strings.Contains(p, fn+"+")
	releaser := strings.Contains(p, fn+".func")
	switch {
	case waiter && releaser:
		return "waiter+releaser"
	case waiter:
		return "waiter"
	case releaser:
		return "releaser"
	}
	return "none"
}

// printHeads prints each record that names a main function: its count line and up to three frames.
func printHeads(p string) {
	for _, rec := range strings.Split(p, "\n\n") {
		if !strings.Contains(rec, "main.") {
			continue
		}
		n := 0
		for _, l := range strings.Split(strings.TrimSpace(rec), "\n") {
			if strings.Contains(l, " @ ") || (strings.HasPrefix(l, "#") && n < 3 && strings.Contains(l, "+0x")) {
				if strings.HasPrefix(l, "#") {
					n++
					f := strings.Fields(l)
					if len(f) >= 3 {
						l = "#   " + f[2]
					}
				} else {
					l = strings.Join(strings.Fields(l)[:2], " ")
				}
				fmt.Println(l)
			}
		}
	}
}
