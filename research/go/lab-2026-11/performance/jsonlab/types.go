package main

import "time"

type Item struct {
	SKU   string  `json:"sku"`
	Qty   int     `json:"qty"`
	Price float64 `json:"price"`
}

type Address struct {
	Street  string `json:"street"`
	City    string `json:"city"`
	Zip     string `json:"zip"`
	Country string `json:"country"`
}

type Order struct {
	ID        int64     `json:"id"`
	Customer  string    `json:"customer"`
	Email     string    `json:"email"`
	Items     []Item    `json:"items"`
	Total     float64   `json:"total"`
	Paid      bool      `json:"paid"`
	CreatedAt time.Time `json:"created_at"`
	Ship      Address   `json:"ship"`
	Tags      []string  `json:"tags"`
}

var sample = Order{
	ID: 123456789, Customer: "Ada Lovelace", Email: "ada@example.com",
	Items: []Item{
		{"SKU-0001", 2, 19.99}, {"SKU-0002", 1, 5.49}, {"SKU-0003", 4, 2.25},
		{"SKU-0004", 1, 99.00}, {"SKU-0005", 3, 12.10},
	},
	Total: 186.27, Paid: true,
	CreatedAt: time.Date(2026, 12, 1, 9, 30, 0, 0, time.UTC),
	Ship:      Address{"1 Analytical Way", "London", "N1 9GU", "GB"},
	Tags:      []string{"priority", "gift"},
}
