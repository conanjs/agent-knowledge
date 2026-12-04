package gen

//go:generate go tool stringer -type=Kind

// Kind is a kind.
type Kind int

// Kinds.
const (
	A Kind = iota
	B
)
