package main

import (
	"bytes"
	"fmt"
	"runtime"
	"slices"
	"strings"
)

const inputs, size = 100, 1 << 20 // 100 inputs of 1 MiB

func heapKiB() uint64 {
	runtime.GC()
	var s runtime.MemStats
	runtime.ReadMemStats(&s)
	return s.HeapAlloc >> 10
}

// read returns a fresh 1 MiB input, as a network or file read would.
func read(i int) []byte {
	b := make([]byte, size)
	copy(b, fmt.Sprintf("id-%07d|", i))
	return b
}

var keepB [][]byte
var keepS []string

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH, "keep a 10-byte prefix of each of 100 inputs of 1 MiB")
	base := heapKiB()
	for i := range inputs {
		keepB = append(keepB, read(i)[:10])
	}
	fmt.Printf("%-40s heap after GC %7d KiB\n", "[]byte: b[:10]", heapKiB()-base)
	keepB = nil
	base = heapKiB()
	for i := range inputs {
		keepB = append(keepB, bytes.Clone(read(i)[:10]))
	}
	fmt.Printf("%-40s heap after GC %7d KiB\n", "[]byte: bytes.Clone(b[:10])", heapKiB()-base)
	keepB = nil
	base = heapKiB()
	for i := range inputs {
		keepB = append(keepB, slices.Clip(read(i)[:10]))
	}
	fmt.Printf("%-40s heap after GC %7d KiB\n", "[]byte: slices.Clip(b[:10])", heapKiB()-base)
	keepB = nil
	base = heapKiB()
	for i := range inputs {
		s := string(read(i))
		keepS = append(keepS, s[:10])
	}
	fmt.Printf("%-40s heap after GC %7d KiB\n", "string: s[:10]", heapKiB()-base)
	keepS = nil
	base = heapKiB()
	for i := range inputs {
		s := string(read(i))
		keepS = append(keepS, strings.Clone(s[:10]))
	}
	fmt.Printf("%-40s heap after GC %7d KiB\n", "string: strings.Clone(s[:10])", heapKiB()-base)
	keepS = nil
	base = heapKiB()
	for i := range inputs {
		keepS = append(keepS, string(read(i)[:10]))
	}
	fmt.Printf("%-40s heap after GC %7d KiB\n", "string: string(b[:10])", heapKiB()-base)
	fmt.Println(len(keepB), len(keepS), keepS[99])
}
