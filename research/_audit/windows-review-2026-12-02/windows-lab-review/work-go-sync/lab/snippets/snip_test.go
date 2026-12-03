package snippets

import (
	"testing"
	"unsafe"
)

func TestShardSize(t *testing.T) {
	t.Logf("unsafe.Sizeof(shard{}) = %d", unsafe.Sizeof(shard{}))
}

// GB-C5 Check it: `go test -race` on a test that runs update while readers loop.
// Here update changes a map inside the shallow copy, as a reader of the snippet might.
func TestUpdateShallowCopyRace(t *testing.T) {
	cfg.Store(&Config{Routes: map[string]string{"a": "1"}})
	done := make(chan struct{})
	go func() {
		defer close(done)
		for range 1000 {
			_ = current().Routes["a"]
		}
	}()
	for i := range 1000 {
		update(func(c *Config) { c.Routes["a"] = string(rune('a' + i%26)) })
	}
	<-done
}
