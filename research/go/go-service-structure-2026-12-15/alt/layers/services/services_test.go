package services

import (
	"testing"

	"example.com/layershop/models"
	"example.com/layershop/repositories"
)

func TestTake(t *testing.T) {
	s := InventoryService{Stock: &repositories.StockRepo{Rows: map[string]models.Product{"pen": {SKU: "pen", InStock: 1}}}}
	if err := s.Take("pen", 2); err != ErrOutOfStock {
		t.Fatal(err)
	}
}
