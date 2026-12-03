// Example (g3): a bounded queue (capacity 64) built on sync.Cond against a buffered channel.
// p producers and p consumers move b.N items. Run:
// go test -run '^$' -bench . -benchmem -count 10 -benchtime 200ms
package queue

import (
	"fmt"
	"sync"
	"testing"
)

type condQueue struct {
	mu       sync.Mutex
	notEmpty sync.Cond
	notFull  sync.Cond
	items    []int
	head     int
	n        int
}

func newCondQueue(capacity int) *condQueue {
	q := &condQueue{items: make([]int, capacity)}
	q.notEmpty.L = &q.mu
	q.notFull.L = &q.mu
	return q
}

func (q *condQueue) Put(v int) {
	q.mu.Lock()
	for q.n == len(q.items) {
		q.notFull.Wait()
	}
	q.items[(q.head+q.n)%len(q.items)] = v
	q.n++
	q.mu.Unlock()
	q.notEmpty.Signal()
}

func (q *condQueue) Get() int {
	q.mu.Lock()
	for q.n == 0 {
		q.notEmpty.Wait()
	}
	v := q.items[q.head]
	q.head = (q.head + 1) % len(q.items)
	q.n--
	q.mu.Unlock()
	q.notFull.Signal()
	return v
}

func BenchmarkQueue(b *testing.B) {
	for _, p := range []int{1, 4} {
		b.Run(fmt.Sprintf("pairs=%d/impl=cond", p), func(b *testing.B) {
			q := newCondQueue(64)
			var wg sync.WaitGroup
			for range p {
				wg.Go(func() {
					for q.Get() >= 0 {
					}
				})
			}
			var pw sync.WaitGroup
			for i := range p {
				pw.Go(func() {
					for j := i; j < b.N; j += p {
						q.Put(j)
					}
				})
			}
			pw.Wait()
			for range p {
				q.Put(-1)
			}
			wg.Wait()
		})
		b.Run(fmt.Sprintf("pairs=%d/impl=chan", p), func(b *testing.B) {
			ch := make(chan int, 64)
			var wg sync.WaitGroup
			for range p {
				wg.Go(func() {
					for range ch {
					}
				})
			}
			var pw sync.WaitGroup
			for i := range p {
				pw.Go(func() {
					for j := i; j < b.N; j += p {
						ch <- j
					}
				})
			}
			pw.Wait()
			close(ch)
			wg.Wait()
		})
	}
}
