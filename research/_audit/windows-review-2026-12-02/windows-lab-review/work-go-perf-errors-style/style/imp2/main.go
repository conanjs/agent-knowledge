package main

import (
	"lab.example/fmtlab/internal/greet/words"
	"golang.org/x/sync/errgroup"
	"strings"
	"fmt"
	"os"
)

func main() {
	var g errgroup.Group
	g.Go(func() error { fmt.Println(strings.ToUpper(words.W())); return nil })
	if err := g.Wait(); err != nil {
		os.Exit(1)
	}
}