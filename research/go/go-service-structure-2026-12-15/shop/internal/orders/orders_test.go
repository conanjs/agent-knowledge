package orders // white-box: may call unexported total

import "testing"

func TestTotal(t *testing.T) {
	if got := total(3, 150); got != 450 {
		t.Fatalf("total(3, 150) = %d, want 450", got)
	}
}
