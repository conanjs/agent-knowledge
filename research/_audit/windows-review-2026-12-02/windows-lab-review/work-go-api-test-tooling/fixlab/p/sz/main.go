package main

import (
	"fmt"
	"unsafe"
)

type Plain struct{ X, Y int }
type First struct {
	_    [0]func()
	X, Y int
}
type Last struct {
	X, Y int
	_    [0]func()
}

func main() {
	fmt.Println("Plain", unsafe.Sizeof(Plain{}), "First", unsafe.Sizeof(First{}), "Last", unsafe.Sizeof(Last{}))
}
