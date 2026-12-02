// Package deprecated: a function is marked Deprecated: and a replacement is added.
package deprecated

// Old returns a fixed greeting.
//
// Deprecated: use New.
func Old() string { return "hello" }

// New returns a greeting for name.
func New(name string) string { return "hello " + name }
