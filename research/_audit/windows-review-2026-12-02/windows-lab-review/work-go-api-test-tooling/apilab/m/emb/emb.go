package emb

import "sync"

type Cache struct {
	sync.Mutex
	m map[string]string
}

type SafeCache struct {
	mu sync.Mutex
	m  map[string]string
}

func (c *SafeCache) Get(k string) string { c.mu.Lock(); defer c.mu.Unlock(); return c.m[k] }
