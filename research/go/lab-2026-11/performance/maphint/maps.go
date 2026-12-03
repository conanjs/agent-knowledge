package main

var sink map[int]int

func fill(m map[int]int, n int) map[int]int {
	for i := range n {
		m[i] = i
	}
	return m
}

func noHint(n int) map[int]int   { return fill(make(map[int]int), n) }
func withHint(n int) map[int]int { return fill(make(map[int]int, n), n) }
