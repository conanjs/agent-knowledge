package shuffle

import "testing"

func TestA(t *testing.T)                 {}
func TestRegister(t *testing.T)          { Register("x") }
func TestCountAfterRegister(t *testing.T) {
	if Count() != 1 {
		t.Fatalf("Count() = %d, want 1", Count())
	}
}
func TestB(t *testing.T) {}
