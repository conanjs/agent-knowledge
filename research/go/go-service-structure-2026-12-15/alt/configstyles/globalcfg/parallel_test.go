package globalcfg

import (
	"testing"
	"time"
)

// Two tests that need different limits and run in parallel: both write C.
func TestLowLimit(t *testing.T) {
	t.Parallel()
	C.Limit = 100
	time.Sleep(20 * time.Millisecond)
	if err := Authorize(500); err != ErrDeclined {
		t.Errorf("limit 100: Authorize(500) = %v, want declined (C.Limit is now %d)", err, C.Limit)
	}
}

func TestHighLimit(t *testing.T) {
	t.Parallel()
	C.Limit = 10000
	time.Sleep(20 * time.Millisecond)
	if err := Authorize(500); err != nil {
		t.Errorf("limit 10000: Authorize(500) = %v, want nil (C.Limit is now %d)", err, C.Limit)
	}
}
