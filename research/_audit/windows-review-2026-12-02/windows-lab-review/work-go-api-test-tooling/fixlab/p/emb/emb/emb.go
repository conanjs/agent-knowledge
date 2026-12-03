package emb

import "sync"

// Cache embeds a mutex.
type Cache struct {
	sync.Mutex
	m map[string]string
}
