// Package lib is the library module of the SA1019 check.
package lib

// Old returns a fixed greeting.
//
// Deprecated: use New, which takes the name to greet.
func Old() string { return "hello" }

// New returns a greeting for name.
func New(name string) string { return "hello " + name }

// Both uses Old from inside its own package.
func Both() string { return Old() + "/" + New("lib") }
