package main

import (
	"fmt"
	"runtime"
	"testing"
)

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH)
	fmt.Printf("incDefer        allocs/op %.0f\n", testing.AllocsPerRun(1000, incDefer))
	fmt.Printf("incExplicit     allocs/op %.0f\n", testing.AllocsPerRun(1000, incExplicit))
	fmt.Printf("deferOnce       allocs/op %.0f\n", testing.AllocsPerRun(1000, func() { _ = deferOnce() }))
	fmt.Printf("deferInLoop(1)  allocs/op %.0f\n", testing.AllocsPerRun(1000, func() { _ = deferInLoop(1) }))
	fmt.Printf("deferInLoop(10) allocs/op %.0f\n", testing.AllocsPerRun(1000, func() { _ = deferInLoop(10) }))
}
