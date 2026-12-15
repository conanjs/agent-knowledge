// Package handlers holds the HTTP handlers of every business area.
package handlers

import (
	"encoding/json"
	"net/http"

	"example.com/layershop/models"
	"example.com/layershop/repositories"
	"example.com/layershop/services"
)

// PlaceOrder goes through the services layer, as intended.
func PlaceOrder(svc services.OrderService) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var o models.Order // the shared model is also the wire format
		json.NewDecoder(r.Body).Decode(&o)
		o, err := svc.Place(o.SKU, o.Qty)
		if err != nil {
			http.Error(w, err.Error(), http.StatusConflict)
			return
		}
		json.NewEncoder(w).Encode(o)
	}
}

// PlaceOrderShortcut is an orders handler that writes inventory's storage
// directly, skipping InventoryService.Take and its check. It compiles: the
// layer folders put no wall between business areas.
func PlaceOrderShortcut(orders *repositories.OrderRepo, stock *repositories.StockRepo) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var o models.Order
		json.NewDecoder(r.Body).Decode(&o)
		stock.Set(o.SKU, stock.Get(o.SKU).InStock-o.Qty)
		json.NewEncoder(w).Encode(orders.Insert(o))
	}
}
