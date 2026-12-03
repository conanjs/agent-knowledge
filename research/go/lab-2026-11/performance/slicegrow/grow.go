package main

import "slices"

// Each function returns its slice, so the backing array escapes to the heap,
// as it does in real code that hands the result to a caller.

func appendNil(n int) []int {
	var s []int
	for i := range n {
		s = append(s, i)
	}
	return s
}

func appendPresized(n int) []int {
	s := make([]int, 0, n)
	for i := range n {
		s = append(s, i)
	}
	return s
}

func indexPresized(n int) []int {
	s := make([]int, n)
	for i := range n {
		s[i] = i
	}
	return s
}

// appendMore adds extra values to a slice that already holds data.
func appendMore(base []int, extra int) []int {
	for i := range extra {
		base = append(base, i)
	}
	return base
}

func appendMoreGrow(base []int, extra int) []int {
	base = slices.Grow(base, extra)
	for i := range extra {
		base = append(base, i)
	}
	return base
}
