// Example (f4): the fix. Both goroutines take the locks in one global order: a before b.
// Run: go run .
package main

import (
	"fmt"
	"sync"
)

// Lock order: a before b. Never take a while holding b.
var a, b sync.Mutex

func main() {
	var wg, ready sync.WaitGroup
	ready.Add(2)
	for range 2 {
		wg.Go(func() {
			ready.Done()
			ready.Wait()
			for range 100_000 {
				a.Lock()
				b.Lock()
				b.Unlock()
				a.Unlock()
			}
		})
	}
	wg.Wait()
	fmt.Println("done: 200000 a-then-b acquisitions, no deadlock")
}
