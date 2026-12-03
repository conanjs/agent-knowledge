// e6-must-init: Must helpers turn a bad argument into a panic; that is right for constants at start-up only.
package main

import (
	"fmt"
	"regexp"
)

var orderID = regexp.MustCompile(`^ord-[0-9]{6}$`) // constant pattern, checked when the program starts

func match(pattern, s string) (bool, error) {
	re, err := regexp.Compile(pattern)
	if err != nil {
		return false, fmt.Errorf("compile filter %q: %w", pattern, err)
	}
	return re.MatchString(s), nil
}

func matchMust(pattern, s string) bool {
	return regexp.MustCompile(pattern).MatchString(s) // pattern from a request
}

func main() {
	fmt.Println("package-level MustCompile:", orderID.MatchString("ord-123456"))
	ok, err := match("ord-(", "ord-1")
	fmt.Println("Compile on user input:", ok, err)
	fmt.Println("MustCompile on user input:")
	matchMust("ord-(", "ord-1")
	fmt.Println("not reached")
}
