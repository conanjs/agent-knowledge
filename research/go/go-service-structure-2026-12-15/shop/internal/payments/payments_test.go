package payments

import (
	"context"
	"errors"
	"testing"
)

func TestAuthorizeAboveLimit(t *testing.T) {
	err := Service{Limit: 100}.Authorize(context.Background(), 101)
	if !errors.Is(err, ErrDeclined) {
		t.Fatalf("Authorize(101) = %v, want ErrDeclined", err)
	}
}
