// "An unbuffered channel makes the data race-free"? Only for the value it copies.
// The sender passes a pointer and keeps writing through it. Run: go run -race .
// With the argument "fixed", the sender stops touching the order after the send.
package main

import (
	"fmt"
	"os"
)

type Order struct {
	Items []string
	Total int
}

func main() {
	fixed := len(os.Args) > 1 && os.Args[1] == "fixed"
	ch := make(chan *Order) // unbuffered
	done := make(chan struct{})
	go func() {
		o := <-ch
		o.Total += 10 // the receiver now owns the order
		close(done)
	}()
	o := &Order{Items: []string{"book"}, Total: 1}
	ch <- o
	if !fixed {
		o.Total += 1 // the sender still writes through the same pointer
	}
	<-done
	fmt.Println("total:", o.Total)
}
