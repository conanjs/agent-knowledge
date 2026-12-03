package lib

type Store interface {
	Get(key string) (string, bool)
}

type Point struct {
	X, Y int
}
