package main

import "testing"

func BenchmarkJoin1000(b *testing.B) {
	b.Run("concat", func(b *testing.B) {
		for b.Loop() {
			sinkS = concat(parts)
		}
	})
	b.Run("builder", func(b *testing.B) {
		for b.Loop() {
			sinkS = builder(parts)
		}
	})
	b.Run("buildergrow", func(b *testing.B) {
		for b.Loop() {
			sinkS = builderGrow(parts)
		}
	})
	b.Run("join", func(b *testing.B) {
		for b.Loop() {
			sinkS = join(parts)
		}
	})
}

func BenchmarkNums1000(b *testing.B) {
	b.Run("fprintf", func(b *testing.B) {
		for b.Loop() {
			sinkS = numsFprintf(nums)
		}
	})
	b.Run("itoa", func(b *testing.B) {
		for b.Loop() {
			sinkS = numsItoa(nums)
		}
	})
	buf := make([]byte, 0, 8192)
	b.Run("appendint", func(b *testing.B) {
		for b.Loop() {
			sinkB = numsAppendInt(buf, nums)
		}
	})
}
