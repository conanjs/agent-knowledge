// Package shop is the rejected option "one flat package": orders, inventory
// and payments are files of the same package.
package shop

import "errors"

var errOutOfStock = errors.New("out of stock")

// stock is inventory's private state; take is the only function meant to change it.
var stock = map[string]int{"pen": 10}

func take(sku string, qty int) error {
	if stock[sku] < qty {
		return errOutOfStock
	}
	stock[sku] -= qty
	return nil
}
