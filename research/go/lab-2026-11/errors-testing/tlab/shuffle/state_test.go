package shuffle

import "testing"

func TestRegister(t *testing.T) { Register("a") }

func TestCountAfterRegister(t *testing.T) {
	if Count() != 1 {
		t.Fatalf("Count() = %d, want 1 (this test silently depends on TestRegister running first)", Count())
	}
}

func TestIndependent1(t *testing.T) {}
func TestIndependent2(t *testing.T) {}
