// Package deprecated calls the function that the new version marks Deprecated:.
package deprecated

import "example.com/api/deprecated"

// Greeting calls Old.
func Greeting() string { return deprecated.Old() }
