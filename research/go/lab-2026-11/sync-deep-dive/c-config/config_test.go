// Example (c): hot configuration read by every request, replaced now and then.
// Readers: atomic.Pointer (read-copy-update) against RWMutex and Mutex,
// while one writer goroutine replaces the configuration every 100 microseconds.
// Run: go test -run '^$' -bench . -benchmem -count 10 -cpu 1,2,4,8 -benchtime 200ms
package config

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

type Config struct {
	Timeout time.Duration
	Limit   int
	Name    string
	Tags    []string
}

var sink atomic.Int64

func base() Config {
	return Config{Timeout: time.Second, Limit: 100, Name: "svc", Tags: []string{"a", "b"}}
}

// writer runs f every 100µs until stop is closed and returns how many swaps it made.
func writer(stop <-chan struct{}, f func(i int)) <-chan int {
	done := make(chan int)
	go func() {
		t := time.NewTicker(100 * time.Microsecond)
		defer t.Stop()
		i := 0
		for {
			select {
			case <-stop:
				done <- i
				return
			case <-t.C:
				i++
				f(i)
			}
		}
	}()
	return done
}

func BenchmarkConfigRead(b *testing.B) {
	b.Run("impl=atomic-pointer", func(b *testing.B) {
		var cur atomic.Pointer[Config]
		c0 := base()
		cur.Store(&c0)
		stop := make(chan struct{})
		swaps := writer(stop, func(i int) {
			next := *cur.Load() // copy, change the copy, publish it
			next.Limit = i
			cur.Store(&next)
		})
		b.RunParallel(func(pb *testing.PB) {
			s := 0
			for pb.Next() {
				c := cur.Load()
				s += c.Limit + int(c.Timeout) + len(c.Name)
			}
			sink.Add(int64(s))
		})
		close(stop)
		b.ReportMetric(float64(<-swaps), "swaps")
	})
	b.Run("impl=rwmutex", func(b *testing.B) {
		var mu sync.RWMutex
		cfg := base()
		stop := make(chan struct{})
		swaps := writer(stop, func(i int) {
			mu.Lock()
			cfg.Limit = i
			mu.Unlock()
		})
		b.RunParallel(func(pb *testing.PB) {
			s := 0
			for pb.Next() {
				mu.RLock()
				s += cfg.Limit + int(cfg.Timeout) + len(cfg.Name)
				mu.RUnlock()
			}
			sink.Add(int64(s))
		})
		close(stop)
		b.ReportMetric(float64(<-swaps), "swaps")
	})
	b.Run("impl=mutex", func(b *testing.B) {
		var mu sync.Mutex
		cfg := base()
		stop := make(chan struct{})
		swaps := writer(stop, func(i int) {
			mu.Lock()
			cfg.Limit = i
			mu.Unlock()
		})
		b.RunParallel(func(pb *testing.PB) {
			s := 0
			for pb.Next() {
				mu.Lock()
				s += cfg.Limit + int(cfg.Timeout) + len(cfg.Name)
				mu.Unlock()
			}
			sink.Add(int64(s))
		})
		close(stop)
		b.ReportMetric(float64(<-swaps), "swaps")
	})
}

// The cost on the write side, one goroutine: a new Config per swap for read-copy-update.
func BenchmarkConfigWrite(b *testing.B) {
	b.Run("impl=atomic-pointer", func(b *testing.B) {
		var cur atomic.Pointer[Config]
		c0 := base()
		cur.Store(&c0)
		i := 0
		for b.Loop() {
			i++
			next := *cur.Load()
			next.Limit = i
			cur.Store(&next)
		}
	})
	b.Run("impl=rwmutex", func(b *testing.B) {
		var mu sync.RWMutex
		cfg := base()
		i := 0
		for b.Loop() {
			i++
			mu.Lock()
			cfg.Limit = i
			mu.Unlock()
		}
		sink.Add(int64(cfg.Limit))
	})
}
