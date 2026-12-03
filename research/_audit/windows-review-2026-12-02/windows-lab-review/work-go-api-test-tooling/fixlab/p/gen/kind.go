package gen

//go:generate go tool stringer -type=Kind

type Kind int

const (
	A Kind = iota
	B
)
