// Direction checks for the timing claims of synchronization-deep-dive.md §4 (review re-run).
package bench

import (
	"fmt"
	"hash/maphash"
	"runtime"
	"sync"
	"sync/atomic"
	"testing"

	"golang.org/x/sync/errgroup"
)

// ---- §4.1 counters ----

func BenchmarkCounterMutex(b *testing.B) {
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
}

func BenchmarkCounterAtomic(b *testing.B) {
	var n atomic.Int64
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			n.Add(1)
		}
	})
	if n.Load() != int64(b.N) {
		b.Fatal("lost update")
	}
}

func BenchmarkCounterCAS(b *testing.B) {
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
}

func BenchmarkCounterChannel(b *testing.B) {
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
}

func BenchmarkCounterShards8(b *testing.B) {
	var shards [64]atomic.Int64
	var id atomic.Int64
	b.RunParallel(func(pb *testing.PB) {
		my := (id.Add(1) - 1) & 63
		for pb.Next() {
			shards[my].Add(1)
		}
	})
}

type paddedCounter struct {
	n atomic.Int64
	_ [120]byte
}

func BenchmarkCounterPadded128(b *testing.B) {
	var shards [64]paddedCounter
	var id atomic.Int64
	b.RunParallel(func(pb *testing.PB) {
		my := (id.Add(1) - 1) & 63
		for pb.Next() {
			shards[my].n.Add(1)
		}
	})
}

func BenchmarkCounterLocal(b *testing.B) {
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
}

// ---- §4.2 map mix and sync.Map allocations ----

const nkeys = 1024

type xs struct{ s uint64 }

func (x *xs) next() uint64 { x.s ^= x.s << 13; x.s ^= x.s >> 7; x.s ^= x.s << 17; return x.s }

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

func (m *syncMap) get(k int) int {
	v, _ := m.m.Load(k)
	return v.(int)
}
func (m *syncMap) set(k, v int) { m.m.Store(k, v) }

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
					r := xs{s: seed.Add(0x9E3779B97F4A7C15) | 1}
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

func BenchmarkSyncMapStore(b *testing.B) {
	b.Run("preboxed-existing-key", func(b *testing.B) {
		var m sync.Map
		var k, v any = 300, 400
		m.Store(k, v)
		b.ReportAllocs()
		b.ResetTimer()
		for range b.N {
			m.Store(k, v)
		}
	})
	b.Run("int-existing-key", func(b *testing.B) {
		var m sync.Map
		m.Store(300, 0)
		b.ReportAllocs()
		b.ResetTimer()
		for i := range b.N {
			m.Store(300, i+1000)
		}
	})
	b.Run("mutex-map-existing-key", func(b *testing.B) {
		var mu sync.Mutex
		m := map[int]int{300: 0}
		b.ReportAllocs()
		b.ResetTimer()
		for i := range b.N {
			mu.Lock()
			m[300] = i + 1000
			mu.Unlock()
		}
	})
}

// ---- §4.3 RWMutex crossover ----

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

// ---- §4.8 tiny tasks ----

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

func BenchmarkTiny(b *testing.B) {
	p := runtime.GOMAXPROCS(0)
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
		b.ReportAllocs()
		for range b.N {
			var g errgroup.Group
			g.SetLimit(p)
			for i := range ntasks {
				g.Go(func() error { results[i] = work(i); return nil })
			}
			g.Wait()
		}
		report(b)
	})
	b.Run("PoolOneIndex", func(b *testing.B) {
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
	b.Run("PoolBatch256", func(b *testing.B) {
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

// ---- §4.9 channel buffer ----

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

// ---- §4.12 configuration ----

type config struct{ a, b, c, d, e, f, g, h int64 } // 64 bytes

func BenchmarkConfigRead(b *testing.B) {
	b.Run("AtomicPointer", func(b *testing.B) {
		var p atomic.Pointer[config]
		p.Store(&config{a: 1})
		stop := make(chan struct{})
		go func() {
			for {
				select {
				case <-stop:
					return
				default:
				}
				next := *p.Load()
				next.a++
				p.Store(&next)
				runtime.Gosched()
			}
		}()
		var sink atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			var s int64
			for pb.Next() {
				s += p.Load().a
			}
			sink.Add(s)
		})
		close(stop)
	})
	b.Run("RWMutex", func(b *testing.B) {
		var mu sync.RWMutex
		cfg := config{a: 1}
		stop := make(chan struct{})
		go func() {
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
		}()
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
	})
}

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
	})
}

// ---- GB-C15 defer ----

var dmu sync.Mutex
var dn int

//go:noinline
func withDefer() { dmu.Lock(); defer dmu.Unlock(); dn++ }

//go:noinline
func directNoinline() { dmu.Lock(); dn++; dmu.Unlock() }

func directInlinable() { dmu.Lock(); dn++; dmu.Unlock() }

func BenchmarkDefer(b *testing.B) {
	b.Run("defer-noinline", func(b *testing.B) {
		for range b.N {
			withDefer()
		}
	})
	b.Run("direct-noinline", func(b *testing.B) {
		for range b.N {
			directNoinline()
		}
	})
	b.Run("direct-inlinable", func(b *testing.B) {
		for range b.N {
			directInlinable()
		}
	})
}

var _ = maphash.MakeSeed
