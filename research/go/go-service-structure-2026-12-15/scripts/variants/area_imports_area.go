package orders

import "example.com/shop/internal/inventory"

// A one-way import between two business areas: no cycle, so it compiles.
var _ = inventory.ErrOutOfStock
