// Example (f1): two goroutines take two locks in opposite order (A then B, B then A).
// Every goroutine ends up blocked, so the runtime reports the deadlock. Run: go run .
package main

import (
	"fmt"
	"sync"
)

var a, b sync.Mutex

func main() {
	var wg, ready sync.WaitGroup
	ready.Add(2)
	wg.Go(func() {
		a.Lock()
		ready.Done()
		ready.Wait() // both goroutines now hold their first lock
		b.Lock()
		b.Unlock()
		a.Unlock()
	})
	wg.Go(func() {
		b.Lock()
		ready.Done()
		ready.Wait()
		a.Lock()
		a.Unlock()
		b.Unlock()
	})
	wg.Wait()
	fmt.Println("done")
}
