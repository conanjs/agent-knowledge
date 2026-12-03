package d

type closer struct{ n *int }

//go:noinline
func (c closer) Close() error { *c.n++; return nil }

func withDefer(n *int) {
	c := closer{n}
	defer c.Close()
	*n++
}

func withoutDefer(n *int) {
	c := closer{n}
	*n++
	c.Close()
}