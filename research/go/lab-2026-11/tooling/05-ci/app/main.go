package main

import (
	"fmt"
	"runtime/debug"
)

var version = "dev"

//go:generate go tool stringer -type=Color
type Color int

const (
	Red Color = iota + 1
	Green
)

func main() {
	bi, _ := debug.ReadBuildInfo()
	fmt.Println("version:", version, "go:", bi.GoVersion, "color:", int(Green))
}
