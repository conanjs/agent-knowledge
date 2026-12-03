// Example (h): 10,000 tiny tasks (sum of 16 ints each), five ways.
// Needs golang.org/x/sync v0.25.0. Run:
// go test -run '^$' -bench . -benchmem -count 10 -cpu 1,8 -benchtime 200ms
package tasks

import (
	"runtime"
	"sync"
	"testing"

	"golang.org/x/sync/errgroup"
)

const nTasks = 10_000

var input = func() [][16]int64 {
	in := make([][16]int64, nTasks)
	for i := range in {
		for j := range in[i] {
			in[i][j] = int64(i + j)
		}
	}
	return in
}()

func work(i int) int64 {
	var s int64
	for _, v := range input[i] {
		s += v
	}
	return s
}

func perTask(b *testing.B) {
	b.ReportMetric(float64(b.Elapsed().Nanoseconds())/float64(b.N)/nTasks, "ns/task")
}

func BenchmarkTasks(b *testing.B) {
	results := make([]int64, nTasks)
	b.Run("impl=sequential", func(b *testing.B) {
		for b.Loop() {
			for i := range nTasks {
				results[i] = work(i)
			}
		}
		perTask(b)
	})
	b.Run("impl=goroutine-per-task", func(b *testing.B) {
		for b.Loop() {
			var wg sync.WaitGroup
			for i := range nTasks {
				wg.Go(func() { results[i] = work(i) })
			}
			wg.Wait()
		}
		perTask(b)
	})
	b.Run("impl=errgroup-setlimit", func(b *testing.B) {
		for b.Loop() {
			var g errgroup.Group
			g.SetLimit(runtime.GOMAXPROCS(0))
			for i := range nTasks {
				g.Go(func() error { results[i] = work(i); return nil })
			}
			_ = g.Wait()
		}
		perTask(b)
	})
	b.Run("impl=worker-pool", func(b *testing.B) {
		for b.Loop() {
			jobs := make(chan int, 256)
			var wg sync.WaitGroup
			for range runtime.GOMAXPROCS(0) {
				wg.Go(func() {
					for i := range jobs {
						results[i] = work(i)
					}
				})
			}
			for i := range nTasks {
				jobs <- i
			}
			close(jobs)
			wg.Wait()
		}
		perTask(b)
	})
	b.Run("impl=worker-pool-batched", func(b *testing.B) {
		const batch = 256
		for b.Loop() {
			jobs := make(chan int, 64) // start index of each batch
			var wg sync.WaitGroup
			for range runtime.GOMAXPROCS(0) {
				wg.Go(func() {
					for start := range jobs {
						for i := start; i < min(start+batch, nTasks); i++ {
							results[i] = work(i)
						}
					}
				})
			}
			for start := 0; start < nTasks; start += batch {
				jobs <- start
			}
			close(jobs)
			wg.Wait()
		}
		perTask(b)
	})
}
