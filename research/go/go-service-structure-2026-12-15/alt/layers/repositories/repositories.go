// Package repositories holds the storage code of every business area.
package repositories

import "example.com/layershop/models"

// OrderRepo stores orders.
type OrderRepo struct{ Rows []models.Order }

// Insert adds an order.
func (r *OrderRepo) Insert(o models.Order) models.Order {
	o.ID = len(r.Rows) + 1
	r.Rows = append(r.Rows, o)
	return o
}

// StockRepo stores stock levels. It must be exported for the services layer,
// so every other package can call it too.
type StockRepo struct{ Rows map[string]models.Product }

// Set overwrites a stock level without any check.
func (r *StockRepo) Set(sku string, n int) { r.Rows[sku] = models.Product{SKU: sku, InStock: n} }

// Get reads a stock level.
func (r *StockRepo) Get(sku string) models.Product { return r.Rows[sku] }
