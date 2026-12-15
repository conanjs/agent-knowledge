package inventory

import "example.com/shop/internal/orders"

// SKUOf reads a field of the orders module's domain type.
func SKUOf(o orders.Order) string { return string(o.SKU) }
