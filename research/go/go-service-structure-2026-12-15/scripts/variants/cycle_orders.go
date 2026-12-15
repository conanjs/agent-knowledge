package orders

import "example.com/shop/internal/inventory"

// placeDirect uses the inventory module's concrete type instead of the
// StockTaker interface that orders declares for itself.
func placeDirect(inv *inventory.Service) { _ = inv }
