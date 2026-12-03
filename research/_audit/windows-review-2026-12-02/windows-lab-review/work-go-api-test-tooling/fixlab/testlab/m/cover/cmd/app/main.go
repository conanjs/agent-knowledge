package main

import (
	"fmt"
	"os"
	"strconv"
)

func classify(n int) string {
	if n > 0 {
		return "positive"
	}
	if n < 0 {
		return "negative"
	}
	return "zero"
}

func main() {
	for _, a := range os.Args[1:] {
		n, _ := strconv.Atoi(a)
		fmt.Println(a, classify(n))
	}
}
