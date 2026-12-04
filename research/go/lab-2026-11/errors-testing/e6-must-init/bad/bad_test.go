package bad

import "testing"

func TestValid(t *testing.T) {
	if !Valid("ord-123456") {
		t.Error(`Valid("ord-123456") = false, want true`)
	}
}
