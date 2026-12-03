package main

import (
	"fmt"
	"os"
)

func main() {
	if len(os.Args) > 1 && os.Args[1] == "5" {
		fmt.Println(os.Args[1], "positive")
		return
	}
	fmt.Println("other")
}
