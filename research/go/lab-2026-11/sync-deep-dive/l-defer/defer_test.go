// "defer Unlock is slow"? Lock, increment, Unlock with and without defer (open-coded defers).
// Run: go test -run '^$' -bench . -benchmem -count 10 -cpu 1 -benchtime 200ms
package deferunlock

import (
	"sync"
	"testing"
)

var (
	mu sync.Mutex
	n  int
)

//go:noinline
func withDefer() {
	mu.Lock()
	defer mu.Unlock()
	n++
}

//go:noinline
func direct() {
	mu.Lock()
	n++
	mu.Unlock()
}

func BenchmarkUnlock(b *testing.B) {
	b.Run("impl=defer", func(b *testing.B) {
		for b.Loop() {
			withDefer()
		}
	})
	b.Run("impl=direct", func(b *testing.B) {
		for b.Loop() {
			direct()
		}
	})
}
