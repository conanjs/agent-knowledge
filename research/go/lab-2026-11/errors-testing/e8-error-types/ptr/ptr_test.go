package ptr

import "testing"

func TestIsQuota(t *testing.T) {
	if IsQuota(&QuotaError{11, 10}) != true {
		t.Error("IsQuota(&QuotaError{11, 10}) = false, want true")
	}
}
