package shop

// placeOrder is in the "orders" file, yet it changes inventory's private map
// directly and skips take's check: inside one package nothing is private.
func placeOrder(sku string, qty int) {
	stock[sku] -= qty
}
