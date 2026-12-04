package main

import (
	"fmt"
	"os"
)

func classify(n int) string {
	switch {
	case n < 0:
		return "negative"
	case n == 0:
		return "zero"
	default:
		return "positive"
	}
}

func main() {
	for _, a := range os.Args[1:] {
		var n int
		fmt.Sscan(a, &n)
		fmt.Println(a, classify(n))
	}
}
