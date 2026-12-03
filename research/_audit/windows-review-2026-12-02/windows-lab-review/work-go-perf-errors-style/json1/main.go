package main

import (
	"encoding/json"
	"fmt"
	"testing"
)

type Order struct {
	ID       string      `json:"id"`
	Customer string      `json:"customer"`
	Currency string      `json:"currency"`
	Items    []OrderItem `json:"items"`
	Total    float64     `json:"total"`
	Paid     bool        `json:"paid"`
}
type OrderItem struct {
	SKU   string  `json:"sku"`
	Name  string  `json:"name"`
	Qty   int     `json:"qty"`
	Price float64 `json:"price"`
}

func main() {
	o := Order{ID: "ord-000123", Customer: "customer-42", Currency: "EUR", Total: 123.45, Paid: true}
	for i := 0; i < 4; i++ {
		o.Items = append(o.Items, OrderItem{SKU: fmt.Sprintf("SKU-%04d", i), Name: "Widget number " + fmt.Sprint(i), Qty: i + 1, Price: 9.99 * float64(i+1)})
	}
	b, _ := json.Marshal(o)
	fmt.Println("order bytes", len(b))
	ma := testing.AllocsPerRun(1000, func() { json.Marshal(o) })
	ua := testing.AllocsPerRun(1000, func() { var x Order; json.Unmarshal(b, &x) })
	fmt.Println("encoding/json: Marshal allocs", ma, "Unmarshal allocs", ua)
}