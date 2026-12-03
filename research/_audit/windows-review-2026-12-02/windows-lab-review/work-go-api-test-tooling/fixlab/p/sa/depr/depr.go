package depr

// Old returns the legacy score.
//
// Deprecated: use New, which handles negative inputs.
func Old() int { return 1 }

// New returns the score.
func New() int { return 2 }
