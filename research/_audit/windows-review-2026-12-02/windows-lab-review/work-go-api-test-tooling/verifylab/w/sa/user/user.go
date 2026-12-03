package user

import "apilab/depr"

// Use calls the deprecated function.
func Use() int { return depr.Old() }
