package main

import "testing"

// Timing for a quiet pass only: open-coded (returns7, eight) against
// stack-allocated (returns8, nine) defers. Not run on the shared machine.
func BenchmarkOne(b *testing.B) {
	for b.Loop() {
		one()
	}
}

func BenchmarkReturns7(b *testing.B) {
	for b.Loop() {
		returns7(3)
	}
}

func BenchmarkReturns8(b *testing.B) {
	for b.Loop() {
		returns8(3)
	}
}

func BenchmarkEight(b *testing.B) {
	for b.Loop() {
		eight()
	}
}

func BenchmarkNine(b *testing.B) {
	for b.Loop() {
		nine()
	}
}
