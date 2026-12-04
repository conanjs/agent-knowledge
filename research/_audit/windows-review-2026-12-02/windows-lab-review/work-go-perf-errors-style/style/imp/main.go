package main

import (
	"lab/greet"
	"golang.org/x/sync/errgroup"
	"strings"
	"fmt"
	"os"
)

func main() {
	var g errgroup.Group
	g.Go(func() error { fmt.Println(greet.Hello(strings.TrimSpace(" lab "))); return nil })
	if err := g.Wait(); err != nil {
		os.Exit(1)
	}
}