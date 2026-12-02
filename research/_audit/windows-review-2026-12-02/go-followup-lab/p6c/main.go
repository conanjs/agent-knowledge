package main

type closer struct{ n int }

func (c *closer) Close() error { c.n++; return nil }

var c = &closer{}

//go:noinline
func sw8(x int) int {
	defer c.Close()
	defer c.Close()
	switch x {
	case 0:
		return 0
	case 1:
		return 1
	case 2:
		return 2
	case 3:
		return 3
	case 4:
		return 4
	case 5:
		return 5
	case 6:
		return 6
	}
	return 7
}

//go:noinline
func sw8v(x, y int) int {
	defer c.Close()
	defer c.Close()
	switch {
	case x == 0:
		return y
	case x == 1:
		return y + 1
	case x == 2:
		return y + 2
	case x == 3:
		return y + 3
	case x == 4:
		return y + 4
	case x == 5:
		return y + 5
	case x == 6:
		return y + 6
	}
	return y + 7
}

func main() { sw8(1); sw8v(1, 2) }
