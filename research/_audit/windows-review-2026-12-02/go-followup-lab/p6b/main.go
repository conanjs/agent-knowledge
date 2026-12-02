package main

type closer struct{ n int }

func (c *closer) Close() error { c.n++; return nil }

var c = &closer{}

//go:noinline
func ifs8(x int) int {
	defer c.Close()
	defer c.Close()
	if x == 0 {
		return 0
	}
	if x == 1 {
		return 1
	}
	if x == 2 {
		return 2
	}
	if x == 3 {
		return 3
	}
	if x == 4 {
		return 4
	}
	if x == 5 {
		return 5
	}
	if x == 6 {
		return 6
	}
	return 7
}

//go:noinline
func three6(x int) int {
	defer c.Close()
	defer c.Close()
	defer c.Close()
	if x == 0 {
		return 0
	}
	if x == 1 {
		return 1
	}
	if x == 2 {
		return 2
	}
	if x == 3 {
		return 3
	}
	if x == 4 {
		return 4
	}
	return 5
}

//go:noinline
func bare16(x int) {
	defer c.Close()
	if x == 0 { return }
	if x == 1 { return }
	if x == 2 { return }
	if x == 3 { return }
	if x == 4 { return }
	if x == 5 { return }
	if x == 6 { return }
	if x == 7 { return }
	if x == 8 { return }
	if x == 9 { return }
	if x == 10 { return }
	if x == 11 { return }
	if x == 12 { return }
	if x == 13 { return }
	if x == 14 { return }
	if x == 15 { return }
}

func main() { ifs8(1); three6(1); bare16(1) }
