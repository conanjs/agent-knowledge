package short

import (
	"testing"
	"time"
)

func TestSlowIntegration(t *testing.T) {
	if testing.Short() {
		t.Skip("needs the database; run without -short")
	}
	time.Sleep(300 * time.Millisecond)
}

func TestFastUnit(t *testing.T) {}
