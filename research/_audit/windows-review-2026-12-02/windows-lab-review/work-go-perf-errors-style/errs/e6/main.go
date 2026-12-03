package main

import (
	"fmt"
	"os"
	"regexp"
)

var orderRE = regexp.MustCompile(`^ord-[0-9]{6}$`)

func main() {
	_, err := regexp.Compile("ord-(")
	fmt.Printf("Compile err: %v\n", err)
	if len(os.Args) > 1 {
		regexp.MustCompile(os.Args[1])
	}
	fmt.Println(orderRE.MatchString("ord-123456"))
}
