package orders

import "example.com/shop/internal/config"

// The orders area fetches its settings from the root configuration.
func maxQty() int { return config.Current.Orders.MaxQty }
