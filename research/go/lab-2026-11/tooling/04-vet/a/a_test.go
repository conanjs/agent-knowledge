package a

import "testing"

func TestLabel(t *testing.T) {
	if got := Label(1); got != "done" {
		t.Fatalf("Label(1) = %q", got)
	}
}
