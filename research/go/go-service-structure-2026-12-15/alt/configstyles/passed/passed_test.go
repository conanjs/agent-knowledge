package passed

import (
	"testing"
	"time"
)

func TestLowLimit(t *testing.T) {
	t.Parallel()
	s := New(Config{Limit: 100})
	time.Sleep(20 * time.Millisecond)
	if err := s.Authorize(500); err != ErrDeclined {
		t.Errorf("Authorize(500) = %v, want declined", err)
	}
}

func TestHighLimit(t *testing.T) {
	t.Parallel()
	s := New(Config{Limit: 10000})
	time.Sleep(20 * time.Millisecond)
	if err := s.Authorize(500); err != nil {
		t.Errorf("Authorize(500) = %v, want nil", err)
	}
}
