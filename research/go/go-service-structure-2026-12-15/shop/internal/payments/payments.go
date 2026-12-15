// Package payments authorizes amounts; here an in-memory stand-in that
// declines any amount above a limit.
package payments

import (
	"context"
	"errors"

	"example.com/shop/internal/kernel"
)

// ErrDeclined is returned for an amount above the limit.
var ErrDeclined = errors.New("payments: declined")

// Service is the payments module's facade.
type Service struct{ Limit kernel.Cents }

// Authorize declines amounts above the limit.
func (s Service) Authorize(ctx context.Context, amount kernel.Cents) error {
	if amount > s.Limit {
		return ErrDeclined
	}
	return nil
}
