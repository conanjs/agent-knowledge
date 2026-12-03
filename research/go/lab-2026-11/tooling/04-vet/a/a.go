package a

import (
	"context"
	"fmt"
	"sync"
	"time"
)

type Counter struct {
	mu sync.Mutex
	n  int
}

// Snapshot takes the Counter by value, so it copies the mutex too.
func Snapshot(c Counter) int { return c.n }

// Wait drops the cancel function of its timeout context.
func Wait(parent context.Context) error {
	ctx, _ := context.WithTimeout(parent, time.Second)
	<-ctx.Done()
	return ctx.Err()
}

// Label computes a string and throws it away.
func Label(n int) string {
	fmt.Sprintf("n=%d", n)
	return "done"
}
