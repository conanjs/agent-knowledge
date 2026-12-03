package main

import (
	"fmt"
	"testing"
	"unsafe"
)

var sinkF float64

func TestSize(t *testing.T) { fmt.Println("sizeof(Rec) =", unsafe.Sizeof(Rec{})) }

func BenchmarkSum(b *testing.B) {
	b.Run("value", func(b *testing.B) {
		for b.Loop() {
			sinkF = sumByValue(recs)
		}
	})
	b.Run("index", func(b *testing.B) {
		for b.Loop() {
			sinkF = sumByIndex(recs)
		}
	})
}

func BenchmarkCall(b *testing.B) {
	b.Run("rangevalue", func(b *testing.B) {
		for b.Loop() {
			sinkF = sumCallByValue(recs)
		}
	})
	b.Run("pointer", func(b *testing.B) {
		for b.Loop() {
			sinkF = sumCallByPointer(recs)
		}
	})
}
