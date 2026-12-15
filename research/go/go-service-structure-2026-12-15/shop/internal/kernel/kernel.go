// Package kernel holds the few value types that every module of the shop shares.
// It imports nothing from the module, so every module may import it.
package kernel

// OrderID identifies an order.
type OrderID int64

// SKU identifies a product (stock-keeping unit).
type SKU string

// Cents is an amount of money in cents.
type Cents int64
