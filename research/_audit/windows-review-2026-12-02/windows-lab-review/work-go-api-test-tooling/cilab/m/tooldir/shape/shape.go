package shape

//go:generate go tool stringer -type=Kind

type Kind int

const (
	Circle Kind = iota
	Square
)
