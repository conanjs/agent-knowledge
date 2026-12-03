package emb

import "sync"

// Cache caches.
type Cache struct {
	sync.Mutex
	m map[string]string
}

// Get gets.
func (c *Cache) Get(k string) string { return c.m[k] }
