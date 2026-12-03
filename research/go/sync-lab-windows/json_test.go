// GB-P15 of knowledge/go/best-practices/performance-and-memory.md, rebuilt from the doc's description:
// Marshal and Unmarshal of an order of about 450 bytes with nested items, through encoding/json.
// In Go 1.27 encoding/json runs on the v2 implementation; build with GOEXPERIMENT=nojsonv2 for the old one.
// json_v2_test.go adds encoding/json/v2, which exists only without that opt-out.
package synclab

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"testing"
)

type Customer struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Email   string `json:"email"`
	Country string `json:"country"`
}

type Item struct {
	SKU      string  `json:"sku"`
	Name     string  `json:"name"`
	Quantity int     `json:"quantity"`
	Price    float64 `json:"price"`
}

type Order struct {
	ID        string   `json:"id"`
	Status    string   `json:"status"`
	CreatedAt string   `json:"created_at"`
	Customer  Customer `json:"customer"`
	Items     []Item   `json:"items"`
	Tags      []string `json:"tags"`
	Total     float64  `json:"total"`
	Paid      bool     `json:"paid"`
}

var order = Order{
	ID:        "ord-2026-000123",
	Status:    "confirmed",
	CreatedAt: "2026-12-01T10:15:30Z",
	Customer:  Customer{ID: "cus-0042", Name: "Example Customer", Email: "customer@example.com", Country: "VN"},
	Items: []Item{
		{SKU: "SKU-1001", Name: "USB-C cable, 2 m", Quantity: 2, Price: 9.5},
		{SKU: "SKU-2002", Name: "Laptop stand", Quantity: 1, Price: 51.25},
		{SKU: "SKU-3003", Name: "Wireless mouse", Quantity: 1, Price: 24.99},
	},
	Tags:  []string{"priority", "gift"},
	Total: 95.24,
	Paid:  true,
}

var orderJSON = mustMarshal()

func mustMarshal() []byte {
	b, err := json.Marshal(order)
	if err != nil {
		panic(err)
	}
	return b
}

// TestOrderSize prints the document size and hash (to compare builds) and checks a round trip.
func TestOrderSize(t *testing.T) {
	t.Logf("order JSON: %d bytes, sha256 %x", len(orderJSON), sha256.Sum256(orderJSON))
	var o Order
	if err := json.Unmarshal(orderJSON, &o); err != nil {
		t.Fatal(err)
	}
	again, _ := json.Marshal(o)
	if !bytes.Equal(again, orderJSON) {
		t.Fatal("round trip changed the document")
	}
}

func BenchmarkJSON(b *testing.B) {
	b.Run("v1API/Marshal", func(b *testing.B) {
		b.ReportAllocs()
		for b.Loop() {
			if _, err := json.Marshal(order); err != nil {
				b.Fatal(err)
			}
		}
	})
	b.Run("v1API/Unmarshal", func(b *testing.B) {
		b.ReportAllocs()
		for b.Loop() {
			var o Order
			if err := json.Unmarshal(orderJSON, &o); err != nil {
				b.Fatal(err)
			}
		}
	})
}
