package helper

import "testing"

func check(t *testing.T, got, want int) {
	if got != want {
		t.Errorf("got %d, want %d", got, want)
	}
}

func checkH(t *testing.T, got, want int) {
	t.Helper()
	if got != want {
		t.Errorf("got %d, want %d", got, want)
	}
}

func TestNoHelper(t *testing.T) { check(t, 2, 3) }
func TestHelper(t *testing.T)   { checkH(t, 2, 3) }
