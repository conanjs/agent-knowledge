// Does Go 1.27.4 still accept GOEXPERIMENT=nosynchashtriemap (the Go 1.24 opt-out
// from the hash-trie sync.Map)? Run: GOEXPERIMENT=nosynchashtriemap go build .
package main

import (
	"fmt"
	"sync"
)

func main() {
	var m sync.Map
	m.Store("k", 1)
	v, ok := m.Load("k")
	fmt.Println(v, ok)
}
