package main

import (
	"fmt"
	"os"
	"time"

	"golang.org/x/sync/errgroup"
)

// A task panics. Does the program end, and where does the panic surface?
func main() {
	defer fmt.Println("main's deferred call ran")
	defer func() {
		if r := recover(); r != nil {
			fmt.Printf("recovered in main around Wait: %v\n", r)
			os.Exit(3)
		}
	}()
	var g errgroup.Group
	g.Go(func() error {
		panic("boom in task")
	})
	g.Go(func() error {
		time.Sleep(50 * time.Millisecond)
		return nil
	})
	err := g.Wait()
	fmt.Println("Wait returned", err)
}
