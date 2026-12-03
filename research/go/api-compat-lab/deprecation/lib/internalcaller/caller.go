// Package internalcaller uses the deprecated lib.Old from another package of the same module.
package internalcaller

import "example.com/lib"

// Greeting calls the deprecated function across a package boundary inside one module.
func Greeting() string { return lib.Old() }
