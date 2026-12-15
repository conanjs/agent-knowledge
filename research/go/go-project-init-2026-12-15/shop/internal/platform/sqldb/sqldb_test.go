package sqldb

import (
	"context"
	"testing"
)

func TestHasTxWithoutOne(t *testing.T) {
	if HasTx(context.Background()) {
		t.Fatal("HasTx(Background) = true, want false")
	}
}
