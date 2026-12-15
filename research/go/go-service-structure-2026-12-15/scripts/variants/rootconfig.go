// Package config is the rejected option "one root configuration package that
// every business area imports".
package config

import (
	"example.com/shop/internal/orders"
	"example.com/shop/internal/payments"
)

// Root composes the owners' structs, so it imports their packages.
type Root struct {
	Orders   orders.Config
	Payments payments.Config
}

// Current is the loaded configuration.
var Current Root
