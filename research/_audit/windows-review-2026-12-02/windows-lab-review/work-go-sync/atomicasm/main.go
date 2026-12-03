package main

import "sync/atomic"

var n atomic.Int64

//go:noinline
func add() int64 { return n.Add(1) }

//go:noinline
func load() int64 { return n.Load() }

//go:noinline
func store(v int64) { n.Store(v) }

func main() { add(); load(); store(3) }
