// Example (f3): the same ABBA deadlock in a program that also serves HTTP on 127.0.0.1.
// The goroutine waiting in Accept keeps the runtime from reporting the deadlock: the program hangs.
// Run: go build -o /root/prog . && timeout -s QUIT 3 /root/prog
package main

import (
	"fmt"
	"net"
	"net/http"
	"sync"
)

var a, b sync.Mutex

func main() {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		panic(err)
	}
	go http.Serve(ln, nil)

	var wg, ready sync.WaitGroup
	ready.Add(2)
	wg.Go(func() {
		a.Lock()
		ready.Done()
		ready.Wait()
		b.Lock()
		b.Unlock()
		a.Unlock()
	})
	wg.Go(func() {
		b.Lock()
		ready.Done()
		ready.Wait()
		a.Lock()
		a.Unlock()
		b.Unlock()
	})
	wg.Wait()
	fmt.Println("done")
}
