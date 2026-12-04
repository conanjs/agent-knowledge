package main

import (
	"strconv"
	"testing"
)

func BenchmarkBuild(b *testing.B) {
	for _, n := range []int{1_000, 1_000_000} {
		b.Run("nil/n="+strconv.Itoa(n), func(b *testing.B) {
			for b.Loop() {
				sink = appendNil(n)
			}
		})
		b.Run("presized/n="+strconv.Itoa(n), func(b *testing.B) {
			for b.Loop() {
				sink = appendPresized(n)
			}
		})
	}
}
