// How many garbage collections an unused sync.Pool item survives (review check of deep dive §3.7).
package main

import (
	"fmt"
	"runtime"
	"sync"
)

func survives(gcs int) bool {
	var p sync.Pool
	x := new([64]byte)
	p.Put(x)
	for range gcs {
		runtime.GC()
	}
	return p.Get() == x
}

func main() {
	runtime.GOMAXPROCS(1)
	for gcs := 0; gcs <= 3; gcs++ {
		n := 0
		for range 100 {
			if survives(gcs) {
				n++
			}
		}
		fmt.Printf("item still in the pool after %d collections: %d of 100 trials\n", gcs, n)
	}
}
