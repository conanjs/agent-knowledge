package main

import (
	"fmt"
	"os"
)

func main() {
	_, err := os.Stat("/no/such/file")
	wrapped := fmt.Errorf("load config: %w", err)
	fmt.Println("os.IsNotExist(err):    ", os.IsNotExist(err))
	fmt.Println("os.IsNotExist(wrapped):", os.IsNotExist(wrapped))
}
