package handlers

import (
	"net/http/httptest"
	"strings"
	"testing"

	"example.com/layershop/models"
	"example.com/layershop/repositories"
)

func TestShortcutSkipsTheStockRule(t *testing.T) {
	stock := &repositories.StockRepo{Rows: map[string]models.Product{"pen": {SKU: "pen", InStock: 10}}}
	h := PlaceOrderShortcut(&repositories.OrderRepo{}, stock)
	rec := httptest.NewRecorder()
	h(rec, httptest.NewRequest("POST", "/orders", strings.NewReader(`{"SKU":"pen","Qty":15}`)))
	t.Logf("orders handler wrote inventory's storage directly: status %d, pens in stock = %d", rec.Code, stock.Get("pen").InStock)
	if stock.Get("pen").InStock != -5 {
		t.Fatal("expected the unchecked write to go through")
	}
}
