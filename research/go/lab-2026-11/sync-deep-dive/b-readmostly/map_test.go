// Example (b): a map read by many goroutines, written by some.
// Four designs at 50, 90, 99 and 100 percent reads.
// Run: go test -run '^$' -bench . -benchmem -count 10 -cpu 1,4,8 -benchtime 100ms
package readmostly

import (
	"fmt"
	"sync"
	"testing"
)

const nKeys = 1024

type kv interface {
	load(k int) (int, bool)
	store(k, v int)
}

type mutexMap struct {
	mu sync.Mutex
	m  map[int]int
}

func (s *mutexMap) load(k int) (int, bool) { s.mu.Lock(); v, ok := s.m[k]; s.mu.Unlock(); return v, ok }
func (s *mutexMap) store(k, v int)         { s.mu.Lock(); s.m[k] = v; s.mu.Unlock() }

type rwMap struct {
	mu sync.RWMutex
	m  map[int]int
}

func (s *rwMap) load(k int) (int, bool) { s.mu.RLock(); v, ok := s.m[k]; s.mu.RUnlock(); return v, ok }
func (s *rwMap) store(k, v int)         { s.mu.Lock(); s.m[k] = v; s.mu.Unlock() }

type syncMap struct{ m sync.Map }

func (s *syncMap) load(k int) (int, bool) {
	v, ok := s.m.Load(k)
	if !ok {
		return 0, false
	}
	return v.(int), true
}
func (s *syncMap) store(k, v int) { s.m.Store(k, v) }

// shard: one mutex and one map per 128-byte cache line.
type shard struct {
	mu sync.Mutex
	m  map[int]int
	_  [112]byte
}

type shardedMap struct{ shards [64]shard }

func (s *shardedMap) load(k int) (int, bool) {
	sh := &s.shards[k&63]
	sh.mu.Lock()
	v, ok := sh.m[k]
	sh.mu.Unlock()
	return v, ok
}
func (s *shardedMap) store(k, v int) {
	sh := &s.shards[k&63]
	sh.mu.Lock()
	sh.m[k] = v
	sh.mu.Unlock()
}

func newKV(impl string) kv {
	var s kv
	switch impl {
	case "mutex":
		s = &mutexMap{m: map[int]int{}}
	case "rwmutex":
		s = &rwMap{m: map[int]int{}}
	case "syncmap":
		s = &syncMap{}
	case "sharded":
		sm := &shardedMap{}
		for i := range sm.shards {
			sm.shards[i].m = map[int]int{}
		}
		s = sm
	}
	for k := range nKeys {
		s.store(k, k)
	}
	return s
}

func BenchmarkMap(b *testing.B) {
	for _, reads := range []uint64{50, 90, 99, 100} {
		for _, impl := range []string{"mutex", "rwmutex", "syncmap", "sharded"} {
			b.Run(fmt.Sprintf("reads=%d/impl=%s", reads, impl), func(b *testing.B) {
				s := newKV(impl)
				var seed uint64
				var seedMu sync.Mutex
				b.RunParallel(func(pb *testing.PB) {
					seedMu.Lock()
					seed++
					x := seed*0x9E3779B97F4A7C15 | 1 // per-goroutine xorshift state
					seedMu.Unlock()
					sum := 0
					for pb.Next() {
						x ^= x << 13
						x ^= x >> 7
						x ^= x << 17
						k := int(x % nKeys)
						if (x>>32)%100 < reads {
							v, _ := s.load(k)
							sum += v
						} else {
							s.store(k, int(x>>40))
						}
					}
					_ = sum
				})
			})
		}
	}
}
