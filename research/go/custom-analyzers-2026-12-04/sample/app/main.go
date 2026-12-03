package main

import (
	"fmt"
	"time"

	"sample/lib"
)

func main() {
	lib.Backoff()
	fmt.Println(lib.Now().IsZero())
	var p *int
	if p == nil {
		fmt.Println(*p) // nilness: nil dereference
	}
	time.Sleep(time.Millisecond)
}
