// Package removefunc: an exported function is removed.
package removefunc

// Current is kept.
func Current() int { return 2 }

// Legacy is removed in the new version.
func Legacy() int { return 1 }
