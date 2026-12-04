package main

import (
	"io"
	"testing"
)

func BenchmarkRender(b *testing.B) {
	for _, c := range []struct {
		name string
		f    func(io.Writer, int)
	}{
		{"new", renderNew},
		{"pool-buffer", renderPool},
		{"pool-slice", renderSlicePool},
		{"pool-ptr-slice", renderPtrPool},
	} {
		b.Run(c.name, func(b *testing.B) {
			b.RunParallel(func(pb *testing.PB) {
				id := 0
				for pb.Next() {
					c.f(io.Discard, id)
					id++
				}
			})
		})
	}
}
