// Example (k1): the counter of example (a), with mutex and channel variants only,
// run with the mutex and block profiles on. Run:
// go test -run '^$' -bench . -cpu 8 -benchtime 1s -mutexprofile mutex.out -blockprofile block.out -o counter.test
package counter

import (
	"sync"
	"testing"
)

func BenchmarkCounter(b *testing.B) {
	b.Run("impl=mutex", func(b *testing.B) {
		var mu sync.Mutex
		var n int64
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				mu.Lock()
				n++
				mu.Unlock()
			}
		})
	})
	b.Run("impl=channel", func(b *testing.B) {
		inc := make(chan struct{})
		done := make(chan int64)
		go func() {
			var n int64
			for range inc {
				n++
			}
			done <- n
		}()
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				inc <- struct{}{}
			}
		})
		close(inc)
		<-done
	})
}
