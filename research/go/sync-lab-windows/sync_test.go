// Timed benchmarks of knowledge/go/concurrency/synchronization-deep-dive.md §4 (and the "defer mu.Unlock()"
// row of §6.1), rebuilt from the doc's descriptions: the original lab programs of 2026-12-01 were not kept.
// Each benchmark names the section it rebuilds. Run with the -cpu lists in README.md.
package synclab

import (
	"fmt"
	"runtime"
	"sync"
	"sync/atomic"
	"testing"

	"golang.org/x/sync/errgroup"
)

// ---- §4.1 One shared counter, seven designs (b.N increments by GOMAXPROCS goroutines) ----

func BenchmarkCounter(b *testing.B) {
	b.Run("Mutex", func(b *testing.B) {
		var mu sync.Mutex
		var n int64
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				mu.Lock()
				n++
				mu.Unlock()
			}
		})
		if n != int64(b.N) {
			b.Fatal("lost update")
		}
	})
	b.Run("Atomic", func(b *testing.B) {
		var n atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				n.Add(1)
			}
		})
		if n.Load() != int64(b.N) {
			b.Fatal("lost update")
		}
	})
	b.Run("CAS", func(b *testing.B) {
		var n, retries atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			var r int64
			for pb.Next() {
				for {
					old := n.Load()
					if n.CompareAndSwap(old, old+1) {
						break
					}
					r++
				}
			}
			retries.Add(r)
		})
		if n.Load() != int64(b.N) {
			b.Fatal("lost update")
		}
		b.ReportMetric(float64(retries.Load())/float64(b.N), "retries/op")
	})
	b.Run("Channel", func(b *testing.B) {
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
		if <-done != int64(b.N) {
			b.Fatal("lost update")
		}
	})
	b.Run("Shards8", func(b *testing.B) {
		var shards [64]atomic.Int64 // 8 bytes apart
		var id atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			my := (id.Add(1) - 1) & 63
			for pb.Next() {
				shards[my].Add(1)
			}
		})
		var sum int64
		for i := range shards {
			sum += shards[i].Load()
		}
		if sum != int64(b.N) {
			b.Fatal("lost update")
		}
	})
	b.Run("Shards128", func(b *testing.B) {
		var shards [64]paddedCounter // 128 bytes apart
		var id atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			my := (id.Add(1) - 1) & 63
			for pb.Next() {
				shards[my].n.Add(1)
			}
		})
		var sum int64
		for i := range shards {
			sum += shards[i].n.Load()
		}
		if sum != int64(b.N) {
			b.Fatal("lost update")
		}
	})
	b.Run("Local", func(b *testing.B) {
		var total atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			var local int64
			for pb.Next() {
				local++
			}
			total.Add(local)
		})
		if total.Load() != int64(b.N) {
			b.Fatal("lost update")
		}
	})
}

type paddedCounter struct {
	n atomic.Int64
	_ [120]byte
}

// ---- §4.2 A read-mostly map at 50, 90, 99 and 100% reads (1,024 int keys, writes overwrite) ----

const nkeys = 1024

type xorshift struct{ s uint64 }

func (x *xorshift) next() uint64 { x.s ^= x.s << 13; x.s ^= x.s >> 7; x.s ^= x.s << 17; return x.s }

type mapImpl interface {
	get(k int) int
	set(k, v int)
}

type mutexMap struct {
	mu sync.Mutex
	m  map[int]int
}

func (m *mutexMap) get(k int) int { m.mu.Lock(); v := m.m[k]; m.mu.Unlock(); return v }
func (m *mutexMap) set(k, v int)  { m.mu.Lock(); m.m[k] = v; m.mu.Unlock() }

type rwMap struct {
	mu sync.RWMutex
	m  map[int]int
}

func (m *rwMap) get(k int) int { m.mu.RLock(); v := m.m[k]; m.mu.RUnlock(); return v }
func (m *rwMap) set(k, v int)  { m.mu.Lock(); m.m[k] = v; m.mu.Unlock() }

type syncMap struct{ m sync.Map }

func (m *syncMap) get(k int) int { v, _ := m.m.Load(k); return v.(int) }
func (m *syncMap) set(k, v int)  { m.m.Store(k, v) }

// shard: a mutex plus a map, padded to 128 bytes.
type shard struct {
	mu sync.Mutex
	m  map[int]int
	_  [112]byte
}

type shardedMap struct{ shards [64]shard }

func (s *shardedMap) at(k int) *shard { return &s.shards[uint(k*0x9E3779B1)>>8&63] }
func (s *shardedMap) get(k int) int  { sh := s.at(k); sh.mu.Lock(); v := sh.m[k]; sh.mu.Unlock(); return v }
func (s *shardedMap) set(k, v int)   { sh := s.at(k); sh.mu.Lock(); sh.m[k] = v; sh.mu.Unlock() }

func newMap(kind string) mapImpl {
	var m mapImpl
	switch kind {
	case "Mutex":
		m = &mutexMap{m: map[int]int{}}
	case "RWMutex":
		m = &rwMap{m: map[int]int{}}
	case "SyncMap":
		m = &syncMap{}
	case "Shards64":
		s := &shardedMap{}
		for i := range s.shards {
			s.shards[i].m = map[int]int{}
		}
		m = s
	}
	for k := range nkeys {
		m.set(k, k)
	}
	return m
}

func BenchmarkMapMix(b *testing.B) {
	for _, reads := range []int{50, 90, 99, 100} {
		for _, kind := range []string{"Mutex", "RWMutex", "SyncMap", "Shards64"} {
			b.Run(fmt.Sprintf("reads=%d/%s", reads, kind), func(b *testing.B) {
				m := newMap(kind)
				var seed atomic.Uint64
				b.ReportAllocs()
				b.ResetTimer()
				b.RunParallel(func(pb *testing.PB) {
					r := xorshift{s: seed.Add(0x9E3779B97F4A7C15) | 1}
					for pb.Next() {
						x := r.next()
						k := int(x % nkeys)
						if int(x>>32%100) < reads {
							m.get(k)
						} else {
							m.set(k, int(x>>20))
						}
					}
				})
			})
		}
	}
}

// ---- §4.3 Where RWMutex starts to beat Mutex (100% reads; the section sums cs integers) ----

func BenchmarkReadSection(b *testing.B) {
	for _, cs := range []int{1, 16, 256, 4096} {
		data := make([]int, cs)
		for i := range data {
			data[i] = i
		}
		b.Run(fmt.Sprintf("cs=%d/Mutex", cs), func(b *testing.B) {
			var mu sync.Mutex
			var sink atomic.Int64
			b.RunParallel(func(pb *testing.PB) {
				s := 0
				for pb.Next() {
					mu.Lock()
					for _, v := range data {
						s += v
					}
					mu.Unlock()
				}
				sink.Add(int64(s))
			})
		})
		b.Run(fmt.Sprintf("cs=%d/RWMutex", cs), func(b *testing.B) {
			var mu sync.RWMutex
			var sink atomic.Int64
			b.RunParallel(func(pb *testing.PB) {
				s := 0
				for pb.Next() {
					mu.RLock()
					for _, v := range data {
						s += v
					}
					mu.RUnlock()
				}
				sink.Add(int64(s))
			})
		})
	}
}

// ---- §4.7 Throughput of a bounded queue (capacity 64): sync.Cond against a buffered channel ----

// condQueue is a ring buffer guarded by one mutex; Put and Get call Broadcast, as in §4.7.
type condQueue struct {
	mu         sync.Mutex
	cond       *sync.Cond
	buf        [64]int
	head, size int
}

func newCondQueue() *condQueue { q := &condQueue{}; q.cond = sync.NewCond(&q.mu); return q }

func (q *condQueue) Put(v int) {
	q.mu.Lock()
	for q.size == len(q.buf) {
		q.cond.Wait()
	}
	q.buf[(q.head+q.size)%len(q.buf)] = v
	q.size++
	q.cond.Broadcast()
	q.mu.Unlock()
}

func (q *condQueue) Get() int {
	q.mu.Lock()
	for q.size == 0 {
		q.cond.Wait()
	}
	v := q.buf[q.head]
	q.head = (q.head + 1) % len(q.buf)
	q.size--
	q.cond.Broadcast()
	q.mu.Unlock()
	return v
}

// BenchmarkQueue: ns/op is per item; b.N items are split over the producer/consumer pairs.
func BenchmarkQueue(b *testing.B) {
	for _, pairs := range []int{1, 4} {
		per := func(b *testing.B, p int) int { return b.N/pairs + boolInt(p < b.N%pairs) }
		b.Run(fmt.Sprintf("pairs=%d/Cond", pairs), func(b *testing.B) {
			q := newCondQueue()
			var wg sync.WaitGroup
			var got atomic.Int64
			for p := range pairs {
				n := per(b, p)
				wg.Go(func() {
					for i := range n {
						q.Put(i)
					}
				})
				wg.Go(func() {
					for range n {
						q.Get()
					}
					got.Add(int64(n))
				})
			}
			wg.Wait()
			if got.Load() != int64(b.N) {
				b.Fatal("lost item")
			}
		})
		b.Run(fmt.Sprintf("pairs=%d/Channel", pairs), func(b *testing.B) {
			ch := make(chan int, 64)
			var wg sync.WaitGroup
			var got atomic.Int64
			for p := range pairs {
				n := per(b, p)
				wg.Go(func() {
					for i := range n {
						ch <- i
					}
				})
				wg.Go(func() {
					for range n {
						<-ch
					}
					got.Add(int64(n))
				})
			}
			wg.Wait()
			if got.Load() != int64(b.N) {
				b.Fatal("lost item")
			}
		})
	}
}

func boolInt(v bool) int {
	if v {
		return 1
	}
	return 0
}

// ---- §4.8 10,000 tiny tasks (each sums 16 integers); ns/task is the doc's "per task" ----

const ntasks = 10000

var input [ntasks][16]int
var results [ntasks]int

func work(i int) int {
	s := 0
	for _, v := range input[i] {
		s += v
	}
	return s
}

func BenchmarkTinyTasks(b *testing.B) {
	report := func(b *testing.B) {
		b.ReportMetric(float64(b.Elapsed().Nanoseconds())/float64(b.N*ntasks), "ns/task")
	}
	b.Run("Sequential", func(b *testing.B) {
		b.ReportAllocs()
		for range b.N {
			for i := range ntasks {
				results[i] = work(i)
			}
		}
		report(b)
	})
	b.Run("GoroutinePerTask", func(b *testing.B) {
		b.ReportAllocs()
		for range b.N {
			var wg sync.WaitGroup
			for i := range ntasks {
				wg.Go(func() { results[i] = work(i) })
			}
			wg.Wait()
		}
		report(b)
	})
	b.Run("ErrgroupSetLimit", func(b *testing.B) {
		p := runtime.GOMAXPROCS(0)
		b.ReportAllocs()
		for range b.N {
			var g errgroup.Group
			g.SetLimit(p)
			for i := range ntasks {
				g.Go(func() error { results[i] = work(i); return nil })
			}
			_ = g.Wait()
		}
		report(b)
	})
	b.Run("WorkersOneIndex", func(b *testing.B) {
		p := runtime.GOMAXPROCS(0)
		b.ReportAllocs()
		for range b.N {
			jobs := make(chan int, p)
			var wg sync.WaitGroup
			for range p {
				wg.Go(func() {
					for i := range jobs {
						results[i] = work(i)
					}
				})
			}
			for i := range ntasks {
				jobs <- i
			}
			close(jobs)
			wg.Wait()
		}
		report(b)
	})
	b.Run("WorkersBatch256", func(b *testing.B) {
		p := runtime.GOMAXPROCS(0)
		b.ReportAllocs()
		for range b.N {
			const batch = 256
			jobs := make(chan [2]int, p)
			var wg sync.WaitGroup
			for range p {
				wg.Go(func() {
					for r := range jobs {
						for i := r[0]; i < r[1]; i++ {
							results[i] = work(i)
						}
					}
				})
			}
			for lo := 0; lo < ntasks; lo += batch {
				jobs <- [2]int{lo, min(lo+batch, ntasks)}
			}
			close(jobs)
			wg.Wait()
		}
		report(b)
	})
}

// ---- §4.9 Channel buffer size for one producer and one consumer (ns/op per message) ----

func BenchmarkChanBuffer(b *testing.B) {
	for _, c := range []int{0, 1, 64, 1024} {
		b.Run(fmt.Sprintf("cap=%d", c), func(b *testing.B) {
			ch := make(chan int, c)
			done := make(chan struct{})
			go func() {
				for range ch {
				}
				close(done)
			}()
			for i := range b.N {
				ch <- i
			}
			close(ch)
			<-done
		})
	}
}

// ---- §4.12 Hot configuration: atomic.Pointer against locks ----

type config struct{ a, b, c, d, e, f, g, h int64 } // 64 bytes

// BenchmarkConfigRead: GOMAXPROCS readers load the configuration while one goroutine replaces it.
func BenchmarkConfigRead(b *testing.B) {
	b.Run("AtomicPointer", func(b *testing.B) {
		var p atomic.Pointer[config]
		p.Store(&config{a: 1})
		stop := make(chan struct{})
		var wg sync.WaitGroup
		wg.Go(func() {
			for {
				select {
				case <-stop:
					return
				default:
				}
				next := *p.Load() // read-copy-update
				next.a++
				p.Store(&next)
				runtime.Gosched()
			}
		})
		var sink atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			var s int64
			for pb.Next() {
				s += p.Load().a
			}
			sink.Add(s)
		})
		close(stop)
		wg.Wait()
	})
	b.Run("RWMutex", func(b *testing.B) {
		var mu sync.RWMutex
		cfg := config{a: 1}
		stop := make(chan struct{})
		var wg sync.WaitGroup
		wg.Go(func() {
			for {
				select {
				case <-stop:
					return
				default:
				}
				mu.Lock()
				cfg.a++
				mu.Unlock()
				runtime.Gosched()
			}
		})
		var sink atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			var s int64
			for pb.Next() {
				mu.RLock()
				s += cfg.a
				mu.RUnlock()
			}
			sink.Add(s)
		})
		close(stop)
		wg.Wait()
	})
	b.Run("Mutex", func(b *testing.B) {
		var mu sync.Mutex
		cfg := config{a: 1}
		stop := make(chan struct{})
		var wg sync.WaitGroup
		wg.Go(func() {
			for {
				select {
				case <-stop:
					return
				default:
				}
				mu.Lock()
				cfg.a++
				mu.Unlock()
				runtime.Gosched()
			}
		})
		var sink atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			var s int64
			for pb.Next() {
				mu.Lock()
				s += cfg.a
				mu.Unlock()
			}
			sink.Add(s)
		})
		close(stop)
		wg.Wait()
	})
}

// BenchmarkConfigWrite: the write side alone, one goroutine.
func BenchmarkConfigWrite(b *testing.B) {
	b.Run("CopyOnWrite", func(b *testing.B) {
		var p atomic.Pointer[config]
		p.Store(&config{})
		b.ReportAllocs()
		for range b.N {
			next := *p.Load()
			next.a++
			p.Store(&next)
		}
	})
	b.Run("InPlaceRWMutex", func(b *testing.B) {
		var mu sync.RWMutex
		cfg := config{}
		b.ReportAllocs()
		for range b.N {
			mu.Lock()
			cfg.a++
			mu.Unlock()
		}
		_ = cfg
	})
}

// ---- §6.1 "defer mu.Unlock() is slow": one lock/unlock pair per call, one goroutine ----

var dmu sync.Mutex
var dn int

//go:noinline
func withDefer() { dmu.Lock(); defer dmu.Unlock(); dn++ }

//go:noinline
func withoutDefer() { dmu.Lock(); dn++; dmu.Unlock() }

func BenchmarkDeferUnlock(b *testing.B) {
	b.Run("Defer", func(b *testing.B) {
		for range b.N {
			withDefer()
		}
	})
	b.Run("Direct", func(b *testing.B) {
		for range b.N {
			withoutDefer()
		}
	})
}
