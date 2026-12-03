// Write through a pointer after sending it (review re-run of GB-C16 / deep dive §6.1).
package main

import (
	"fmt"
	"os"
)

type order struct{ Total int }

func main() {
	writeAfterSend := len(os.Args) > 1 && os.Args[1] == "write"
	ch := make(chan *order) // unbuffered
	done := make(chan struct{})
	go func() {
		o := <-ch
		o.Total += 10
		fmt.Println("receiver saw", o.Total)
		close(done)
	}()
	o := &order{}
	ch <- o
	if writeAfterSend {
		o.Total += 1
	}
	<-done
}
