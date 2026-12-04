package helper

import "testing"

func checkNoHelper(t *testing.T, got, want int) {
	if got != want {
		t.Errorf("got %d, want %d", got, want) // line 7
	}
}

func checkHelper(t *testing.T, got, want int) {
	t.Helper()
	if got != want {
		t.Errorf("got %d, want %d", got, want) // line 14
	}
}

func TestWithoutHelper(t *testing.T) {
	checkNoHelper(t, 1, 1)
	checkNoHelper(t, 2, 3) // line 20: the failing call
}

func TestWithHelper(t *testing.T) {
	checkHelper(t, 1, 1)
	checkHelper(t, 2, 3) // line 25: the failing call
}
