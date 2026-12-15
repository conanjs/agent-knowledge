package orders_test // black-box: only the exported API

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"example.com/shop/internal/orders"
)

func TestResponseJSON(t *testing.T) {
	o := orders.Order{ID: 7, SKU: "pen", Qty: 2, Total: 300, PaymentToken: "tok_secret"}
	got, err := json.Marshal(orders.NewResponse(o))
	if err != nil {
		t.Fatal(err)
	}
	want, err := os.ReadFile(filepath.Join("testdata", "response.golden"))
	if err != nil {
		t.Fatal(err)
	}
	if string(got)+"\n" != string(want) {
		t.Fatalf("JSON = %s, want %s", got, want)
	}
}
