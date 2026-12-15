package orders

import "example.com/shop/internal/inventory/internal/stockrules"

// The orders module reaches into a package private to inventory.
var _ = stockrules.Check
