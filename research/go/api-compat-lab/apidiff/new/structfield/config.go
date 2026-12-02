// Package structfield: an exported struct gains a field.
package structfield

import "time"

// Config holds settings.
type Config struct {
	Addr    string
	Timeout time.Duration
}
