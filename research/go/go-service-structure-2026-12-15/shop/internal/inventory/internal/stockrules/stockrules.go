// Package stockrules is private to the inventory module: only packages under
// internal/inventory/ may import it.
package stockrules

import "errors"

// ErrBadQuantity reports a quantity that is not positive.
var ErrBadQuantity = errors.New("inventory: quantity must be positive")

// Check validates a requested quantity.
func Check(qty int) error {
	if qty <= 0 {
		return ErrBadQuantity
	}
	return nil
}
