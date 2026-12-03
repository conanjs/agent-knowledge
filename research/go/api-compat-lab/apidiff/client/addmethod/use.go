// Package addmethod calls the existing method.
package addmethod

import "example.com/api/addmethod"

// Send calls Do.
func Send() error { return addmethod.Client{}.Do() }
