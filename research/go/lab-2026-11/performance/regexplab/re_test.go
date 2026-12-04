package main

import "testing"

func BenchmarkValid(b *testing.B) {
	b.Run("once", func(b *testing.B) {
		for b.Loop() {
			sinkOK = validGlobal("order-12345")
		}
	})
	b.Run("percall", func(b *testing.B) {
		for b.Loop() {
			sinkOK = validCompileEach("order-12345")
		}
	})
}
