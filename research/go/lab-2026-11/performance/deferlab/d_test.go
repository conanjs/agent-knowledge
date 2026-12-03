package main

import "testing"

func BenchmarkLock(b *testing.B) {
	b.Run("defer", func(b *testing.B) {
		for b.Loop() {
			incDefer()
		}
	})
	b.Run("explicit", func(b *testing.B) {
		for b.Loop() {
			incExplicit()
		}
	})
}

func BenchmarkDeferKind(b *testing.B) {
	b.Run("once", func(b *testing.B) {
		for b.Loop() {
			_ = deferOnce()
		}
	})
	b.Run("inloop", func(b *testing.B) {
		for b.Loop() {
			_ = deferInLoop(1)
		}
	})
}
