package main

import (
	"fmt"
	"runtime"
	"testing"
)

var sinkOK bool

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH)
	in := []string{"order-12345", "bad id"}
	for _, s := range in {
		fmt.Printf("%-14q compiled once:  allocs/op %3.0f  match %v\n", s, testing.AllocsPerRun(1000, func() { sinkOK = validGlobal(s) }), validGlobal(s))
		fmt.Printf("%-14q compiled per call: allocs/op %3.0f  match %v\n", s, testing.AllocsPerRun(1000, func() { sinkOK = validCompileEach(s) }), validCompileEach(s))
	}
}
