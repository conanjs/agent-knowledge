// Package variadic calls the library function and stores it as a function value.
package variadic

import "example.com/api/variadic"

// Call passes one argument.
func Call() error { return variadic.Dial("localhost:1") }

// F holds the function in a variable of the old function type.
var F func(string) error = variadic.Dial
