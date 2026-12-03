package main

type Registry struct{ m map[string]int }

func main() {
	var r Registry
	r.m["a"] = 1
}
