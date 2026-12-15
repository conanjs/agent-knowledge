// Package models is the rejected option "folders by technical layer": every
// business area's types sit here, and every other layer imports it.
package models

// Order belongs to the orders area.
type Order struct {
	ID  int
	SKU string
	Qty int
}

// Product belongs to the inventory area.
type Product struct {
	SKU     string
	InStock int
}
