package main

import (
	"fmt"
	"unsafe"
)

type P struct{ X, Y int }
type F struct {
	_    [0]func()
	X, Y int
}
type L struct {
	X, Y int
	_    [0]func()
}

func main() { fmt.Println(unsafe.Sizeof(P{}), unsafe.Sizeof(F{}), unsafe.Sizeof(L{})) }
