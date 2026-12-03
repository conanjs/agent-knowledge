package short

import (
	"testing"
	"time"
)

func TestFast(t *testing.T) {}
func TestSlowIntegration(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	time.Sleep(300 * time.Millisecond)
}
