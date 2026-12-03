// Package lib is version 1 of a small library.
package lib

// Store is implemented by callers (for example, test doubles).
type Store interface {
	Get(key string) (string, bool)
}

// Point is compared with == by callers.
type Point struct {
	X, Y int
}

// Old is kept for compatibility.
//
// Deprecated: use New instead.
func Old() int { return 1 }

// New replaces Old.
func New() int { return 2 }
