// Package greet is the second package of the coverage lab.
package greet

import "strings"

// Hello returns a greeting; the branches give the coverage report something to count.
func Hello(name string, loud bool) string {
	if name == "" {
		name = "world"
	}
	msg := "hello, " + name
	if loud {
		return strings.ToUpper(msg) + "!"
	}
	return msg
}

// Bye is called by only some modes.
func Bye(name string) string {
	return "bye, " + name
}
