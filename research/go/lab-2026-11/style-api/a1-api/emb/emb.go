package emb

import (
	"fmt"
	"reflect"
	"sync"
)

// Cache embeds sync.Mutex: Lock and Unlock become part of its API.
type Cache struct {
	sync.Mutex
	m map[string]string
}

// SafeCache keeps the mutex unexported.
type SafeCache struct {
	mu sync.Mutex
	m  map[string]string
}

func (c *SafeCache) Get(k string) string { c.mu.Lock(); defer c.mu.Unlock(); return c.m[k] }

func Methods() {
	for _, v := range []any{&Cache{}, &SafeCache{}} {
		t := reflect.TypeOf(v)
		var names []string
		for i := range t.NumMethod() {
			names = append(names, t.Method(i).Name)
		}
		fmt.Printf("%-16s exported methods: %v\n", t.String(), names)
	}
	var s struct{ m map[string]int }
	defer func() { fmt.Println("zero value with a nil map field, write panics:", recover()) }()
	s.m["x"] = 1
}
