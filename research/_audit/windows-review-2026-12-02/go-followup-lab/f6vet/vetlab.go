package vetlab

import (
	"fmt"
	"sync"
)

type Counter struct {
	mu sync.Mutex
	n  int
}

// Snapshot copies the lock (copylocks) and drops a result (unusedresult).
func Snapshot(c Counter) int {
	fmt.Sprintf("n=%d", c.n)
	return c.n
}
