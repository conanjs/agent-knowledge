// e7-recover-stack: after recover, the panic value alone does not say where the panic happened.
package main

import (
	"fmt"
	"runtime/debug"
	"strings"
)

type job struct{ items []int }

func (j job) third() int { return j.items[2] }

func runPlain(j job) (err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("job panicked: %v", r)
		}
	}()
	_ = j.third()
	return nil
}

func runWithStack(j job) (err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("job panicked: %v\n%s", r, debug.Stack())
		}
	}()
	_ = j.third()
	return nil
}

func main() {
	plain := runPlain(job{items: []int{1}})
	fmt.Printf("without the stack (%d line):\n%v\n\n", strings.Count(plain.Error(), "\n")+1, plain)
	full := runWithStack(job{items: []int{1}})
	fmt.Printf("with debug.Stack (%d lines):\n%v\n", strings.Count(full.Error(), "\n")+1, full)
}
