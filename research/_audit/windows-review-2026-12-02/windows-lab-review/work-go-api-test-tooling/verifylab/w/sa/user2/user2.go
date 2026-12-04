package user2

import "apilab/depr"

// Wrap wraps Old.
//
// Deprecated: use depr.New.
func Wrap() int { return depr.Old() }
