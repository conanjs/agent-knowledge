package main

import "testing"

func BenchmarkFill100k(b *testing.B) {
	b.Run("nohint", func(b *testing.B) {
		for b.Loop() {
			sink = noHint(100_000)
		}
	})
	b.Run("hint", func(b *testing.B) {
		for b.Loop() {
			sink = withHint(100_000)
		}
	})
}
