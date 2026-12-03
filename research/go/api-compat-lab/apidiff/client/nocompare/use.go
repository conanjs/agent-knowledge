// Package nocompare compares two values of the library struct.
package nocompare

import "example.com/api/nocompare"

// Same reports whether a and b are equal.
func Same(a, b nocompare.Point) bool { return a == b }
