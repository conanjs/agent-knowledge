package main

import (
	"fmt"
	"os"
)

func main() {
	_, err := os.Open("/nope")
	wrapped := fmt.Errorf("load: %w", err)
	fmt.Printf("os.IsNotExist(err): %v\n", os.IsNotExist(err))
	fmt.Printf("os.IsNotExist(wrapped): %v\n", os.IsNotExist(wrapped))
}
