package main

import (
	"fmt"
	"runtime"
	"testing"
)

type Point struct{ X, Y, Z float64 }

// Small constructor: inlinable, returns a pointer.
func NewPoint(x, y, z float64) *Point { return &Point{x, y, z} }

// Same constructor, kept out of line (as a big constructor would be).
//
//go:noinline
func NewPointNoInline(x, y, z float64) *Point { return &Point{x, y, z} }

// Value constructor.
//
//go:noinline
func MakePoint(x, y, z float64) Point { return Point{x, y, z} }

func (p *Point) Norm2() float64 { return p.X*p.X + p.Y*p.Y + p.Z*p.Z }

var (
	in    = []float64{1, 2, 3}
	sinkF float64
	sinkP *Point
)

func run(name string, f func()) {
	fmt.Printf("%-58s allocs/op %.0f\n", name, testing.AllocsPerRun(1000, f))
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH)
	run("NewPoint (inlined), pointer used locally", func() { sinkF = NewPoint(in[0], in[1], in[2]).Norm2() })
	run("NewPointNoInline, pointer used locally", func() { sinkF = NewPointNoInline(in[0], in[1], in[2]).Norm2() })
	run("MakePoint (value, not inlined), used locally", func() { p := MakePoint(in[0], in[1], in[2]); sinkF = p.Norm2() })
	run("NewPoint (inlined), pointer stored in a global", func() { sinkP = NewPoint(in[0], in[1], in[2]) })
}
