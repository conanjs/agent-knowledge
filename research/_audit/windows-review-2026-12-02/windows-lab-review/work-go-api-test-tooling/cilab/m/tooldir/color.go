package tooldir

//go:generate go tool stringer -type=Color

type Color int

const (
	Red Color = iota
	Green
)

const Blue Color = 2
