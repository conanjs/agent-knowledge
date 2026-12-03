package main

import (
	"bufio"
	"os"
	"testing"
)

func BenchmarkWrite10000Lines(b *testing.B) {
	f, err := os.OpenFile(os.DevNull, os.O_WRONLY, 0)
	if err != nil {
		b.Fatal(err)
	}
	defer f.Close()
	b.Run("unbuffered", func(b *testing.B) {
		for b.Loop() {
			writeLines(f, 10_000)
		}
	})
	b.Run("bufio", func(b *testing.B) {
		for b.Loop() {
			w := bufio.NewWriter(f)
			writeLines(w, 10_000)
			if err := w.Flush(); err != nil {
				b.Fatal(err)
			}
		}
	})
}
