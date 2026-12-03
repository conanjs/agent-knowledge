package c

// Count does not type-check: vet cannot run its analyzers on this package.
func Count() int { return "three" }
