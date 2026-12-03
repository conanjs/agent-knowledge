// Package nocompare: a comparable exported struct gains a slice field (GB-A3).
package nocompare

// Point is a value type that callers compare with ==.
type Point struct {
	X, Y int
	Tags []string
}
