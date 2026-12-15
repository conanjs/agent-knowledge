// Package services holds the business rules of every business area.
package services

import (
	"errors"

	"example.com/layershop/models"
	"example.com/layershop/repositories"
)

// ErrOutOfStock is returned by Take.
var ErrOutOfStock = errors.New("out of stock")

// InventoryService owns the stock rule: never below zero.
type InventoryService struct{ Stock *repositories.StockRepo }

// Take removes qty units after checking the level.
func (s InventoryService) Take(sku string, qty int) error {
	p := s.Stock.Get(sku)
	if p.InStock < qty {
		return ErrOutOfStock
	}
	s.Stock.Set(sku, p.InStock-qty)
	return nil
}

// OrderService places orders.
type OrderService struct {
	Orders    *repositories.OrderRepo
	Inventory InventoryService
}

// Place takes the stock and stores the order.
func (s OrderService) Place(sku string, qty int) (models.Order, error) {
	if err := s.Inventory.Take(sku, qty); err != nil {
		return models.Order{}, err
	}
	return s.Orders.Insert(models.Order{SKU: sku, Qty: qty}), nil
}
