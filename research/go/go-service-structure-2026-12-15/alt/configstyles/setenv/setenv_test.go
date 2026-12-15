// Package setenv shows what the testing package does when a test changes the
// process environment and also asks to run in parallel.
package setenv

import (
	"os"
	"testing"
)

func TestParallelThenSetenv(t *testing.T) {
	t.Parallel()
	t.Setenv("PAYMENTS_TIMEOUT", "2s")
}

func TestSetenvThenParallel(t *testing.T) {
	t.Setenv("PAYMENTS_TIMEOUT", "2s")
	t.Parallel()
}

func TestSetenvAlone(t *testing.T) {
	t.Setenv("PAYMENTS_TIMEOUT", "2s")
	if os.Getenv("PAYMENTS_TIMEOUT") != "2s" {
		t.Fatal("not set")
	}
}
