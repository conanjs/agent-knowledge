package orders_test

import (
	"encoding/json"
	"testing"

	"example.com/shop/internal/orders"
)

func TestPrintJSON(t *testing.T) {
	o := orders.Order{ID: 7, SKU: "pen", Qty: 2, Total: 300, PaymentToken: "tok_secret"}
	domain, _ := json.Marshal(o)
	dto, _ := json.Marshal(orders.NewResponse(o))
	t.Logf("domain type: %s", domain)
	t.Logf("DTO:         %s", dto)
}
