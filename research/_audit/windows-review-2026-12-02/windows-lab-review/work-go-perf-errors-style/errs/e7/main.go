package main

import (
	"fmt"
	"runtime/debug"
	"strings"
)

func first(xs []int) int  { return second(xs) }
func second(xs []int) int { return third(xs) }
func third(xs []int) int {
	return xs[2]
}

func job(withStack bool) (err error) {
	defer func() {
		if v := recover(); v != nil {
			if withStack {
				err = fmt.Errorf("job panicked: %v\n%s", v, debug.Stack())
			} else {
				err = fmt.Errorf("job panicked: %v", v)
			}
		}
	}()
	first([]int{1})
	return nil
}

func main() {
	e1 := job(false)
	fmt.Printf("lines=%d\n%v\n", strings.Count(e1.Error(), "\n")+1, e1)
	e2 := job(true)
	fmt.Printf("lines=%d\n%v\n", strings.Count(strings.TrimRight(e2.Error(), "\n"), "\n")+1, e2)
}
