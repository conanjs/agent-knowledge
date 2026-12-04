// The catalog's code blocks, verbatim, with only the declarations they leave out (review compile check).
package snippets

import (
	"hash/maphash"
	"runtime"
	"sync"
	"sync/atomic"
)

type Config struct{ Routes map[string]string }

// GB-C5, verbatim
var cfg atomic.Pointer[Config]

func current() *Config { return cfg.Load() } // readers: never write shared memory

func update(f func(*Config)) { // one writer goroutine
	next := *cfg.Load() // copy
	f(&next)            // change the copy
	cfg.Store(&next)    // publish
}

// GB-C7, verbatim; `seed` is not declared in the doc
var seed = maphash.MakeSeed()

type shard struct {
	mu sync.Mutex
	m  map[string]int
	_  [112]byte // keep each shard on its own 128 bytes
}
type Sharded struct{ shards [64]shard }

func (s *Sharded) at(k string) *shard { return &s.shards[maphash.String(seed, k)&63] }

// GB-C11, verbatim inside a function; n, results, work are not declared in the doc
func pool(n int, results []int, work func(int) int) {
	var wg sync.WaitGroup
	const batch = 256
	jobs := make(chan [2]int, runtime.GOMAXPROCS(0))
	for range runtime.GOMAXPROCS(0) {
		wg.Go(func() {
			for r := range jobs {
				for i := r[0]; i < r[1]; i++ {
					results[i] = work(i)
				}
			}
		})
	}
	for lo := 0; lo < n; lo += batch {
		jobs <- [2]int{lo, min(lo+batch, n)}
	}
	close(jobs)
	wg.Wait()
}
