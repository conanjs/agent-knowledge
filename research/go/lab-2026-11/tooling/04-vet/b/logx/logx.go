// Package logx wraps fmt.Printf; vet's printf analyzer records that as a fact.
package logx

import "fmt"

// Logf prints a formatted line.
func Logf(format string, args ...any) { fmt.Printf(format+"\n", args...) }
