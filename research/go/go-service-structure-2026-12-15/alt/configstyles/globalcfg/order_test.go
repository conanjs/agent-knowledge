package globalcfg

import "testing"

// Run one after the other, in file order: the first test leaves its value behind.
func TestSeqSetsLowLimit(t *testing.T) {
	C.Limit = 100
	if err := Authorize(500); err != ErrDeclined {
		t.Fatal(err)
	}
}

func TestSeqExpectsDefault(t *testing.T) {
	if err := Authorize(500); err != nil {
		t.Errorf("expected the default limit 1000, but C.Limit is %d: Authorize(500) = %v", C.Limit, err)
	}
}
