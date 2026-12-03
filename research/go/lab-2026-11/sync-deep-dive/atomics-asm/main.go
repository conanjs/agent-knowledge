// The machine instructions behind sync/atomic and the Mutex fast path on arm64.
// Run: go build -o /root/prog . && go tool objdump -s 'main\.(add|load|store|cas|lock)$' /root/prog
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
)

var n atomic.Int64

//go:noinline
func add() int64 { return n.Add(1) }

//go:noinline
func load() int64 { return n.Load() }

//go:noinline
func store(v int64) { n.Store(v) }

//go:noinline
func cas(old, v int64) bool { return n.CompareAndSwap(old, v) }

//go:noinline
func lock(m *sync.Mutex) { m.Lock() }

func main() {
	var m sync.Mutex
	lock(&m)
	store(1)
	fmt.Println(add(), load(), cas(2, 3))
}
