// Example (g2): a bounded queue built on sync.Cond, consumers written with
// "if empty { Wait }" against "for empty { Wait }". Put uses Broadcast, so several
// consumers wake for one item. Counts the wake-ups that found the queue empty
// (in real code, the next line items[0] would panic with index out of range).
// Run: go run .
package main

import (
	"fmt"
	"runtime"
	"sync"
	"sync/atomic"
)

type queue struct {
	mu       sync.Mutex
	notEmpty *sync.Cond
	notFull  *sync.Cond
	items    []int
	capacity int
	useIf    bool
	emptyHit atomic.Int64
}

func newQueue(capacity int, useIf bool) *queue {
	q := &queue{capacity: capacity, useIf: useIf}
	q.notEmpty = sync.NewCond(&q.mu)
	q.notFull = sync.NewCond(&q.mu)
	return q
}

func (q *queue) Put(v int) {
	q.mu.Lock()
	for len(q.items) == q.capacity {
		q.notFull.Wait()
	}
	q.items = append(q.items, v)
	q.mu.Unlock()
	q.notEmpty.Broadcast()
}

func (q *queue) Get() int {
	q.mu.Lock()
	defer q.mu.Unlock()
	for {
		if q.useIf {
			if len(q.items) == 0 {
				q.notEmpty.Wait()
			}
		} else {
			for len(q.items) == 0 {
				q.notEmpty.Wait()
			}
		}
		if len(q.items) == 0 { // only reachable with "if": woke, but another consumer took the item
			q.emptyHit.Add(1)
			continue
		}
		v := q.items[0]
		q.items = q.items[1:]
		q.notFull.Signal()
		return v
	}
}

func trial(useIf bool) (emptyWakeups int64, sum int64) {
	const items, consumers = 20000, 4
	q := newQueue(8, useIf)
	var total atomic.Int64
	var wg sync.WaitGroup
	for range consumers {
		wg.Go(func() {
			for {
				v := q.Get()
				if v < 0 {
					return
				}
				total.Add(int64(v))
			}
		})
	}
	for i := 1; i <= items; i++ {
		q.Put(i)
	}
	for range consumers {
		q.Put(-1)
	}
	wg.Wait()
	return q.emptyHit.Load(), total.Load()
}

func main() {
	fmt.Println("GOMAXPROCS", runtime.GOMAXPROCS(0), runtime.Version())
	for _, useIf := range []bool{true, false} {
		name := "for-loop"
		if useIf {
			name = "if"
		}
		var hits []int64
		for range 5 {
			h, sum := trial(useIf)
			if sum != 20000*20001/2 {
				panic("lost items")
			}
			hits = append(hits, h)
		}
		fmt.Printf("%-8s wake-ups that found the queue empty, 5 trials of 20000 items: %v\n", name, hits)
	}
}
