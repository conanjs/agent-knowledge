package main

import (
	"fmt"
	"regexp"
)

func main() {
	_, err := regexp.Compile("(")
	fmt.Println(err)
}
