// Example (b2): where RWMutex starts to beat Mutex for readers.
// 100 percent reads; the read critical section sums cs ints.
// Run: go test -run '^$' -bench . -benchmem -count 10 -cpu 1,8 -benchtime 100ms
package crossover

import (
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
)

var data = func() []int {
	d := make([]int, 4096)
	for i := range d {
		d[i] = i
	}
	return d
}()

var sink atomic.Int64

func BenchmarkRead(b *testing.B) {
	for _, cs := range []int{1, 16, 256, 4096} {
		b.Run(fmt.Sprintf("cs=%d/impl=mutex", cs), func(b *testing.B) {
			var mu sync.Mutex
			b.RunParallel(func(pb *testing.PB) {
				s := 0
				for pb.Next() {
					mu.Lock()
					for _, v := range data[:cs] {
						s += v
					}
					mu.Unlock()
				}
				sink.Add(int64(s))
			})
		})
		b.Run(fmt.Sprintf("cs=%d/impl=rwmutex", cs), func(b *testing.B) {
			var mu sync.RWMutex
			b.RunParallel(func(pb *testing.PB) {
				s := 0
				for pb.Next() {
					mu.RLock()
					for _, v := range data[:cs] {
						s += v
					}
					mu.RUnlock()
				}
				sink.Add(int64(s))
			})
		})
	}
}
