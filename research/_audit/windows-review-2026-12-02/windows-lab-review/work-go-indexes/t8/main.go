package main

import (
	"fmt"
	"regexp"
)

func main() {
	re := regexp.MustCompile(`(\w+)@`)
	fmt.Printf("$1x   -> %q\n", re.ReplaceAllString("bob@", "$1x"))
	fmt.Printf("${1}x -> %q\n", re.ReplaceAllString("bob@", "${1}x"))
}
