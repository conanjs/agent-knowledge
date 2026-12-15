package orders

import (
	"context"
	"net/http"
	"regexp"

	"example.com/shop/internal/kernel"
	"example.com/shop/internal/platform/env"
	"example.com/shop/internal/platform/httpapi"
)

// Config is what the orders area needs. Variable: ORDERS_MAX_QTY.
type Config struct {
	MaxQty int // largest quantity one order may ask for
}

// LoadConfig reads the group; r already carries the owner's prefix.
func LoadConfig(r *env.Reader) Config {
	c := Config{MaxQty: r.Int("MAX_QTY", 100)}
	if c.MaxQty < 1 {
		r.Errorf("MAX_QTY", "must be at least 1, got %d", c.MaxQty)
	}
	return c
}

// CreateRequest is the request DTO: the only JSON fields a client may send to
// place an order. The order's ID, total and payment token are not here, so a
// client cannot set them.
type CreateRequest struct {
	SKU       string `json:"sku"`
	Qty       int    `json:"qty"`
	UnitCents int64  `json:"unit_cents"`
}

var skuPattern = regexp.MustCompile(`^[a-z0-9-]{1,32}$`)

// Validate checks the request on its own, without the database, and returns
// every problem at once.
func (r CreateRequest) Validate(c Config) []httpapi.FieldError {
	var out []httpapi.FieldError
	if !skuPattern.MatchString(r.SKU) {
		out = append(out, httpapi.FieldError{Field: "sku", Problem: "must be 1 to 32 characters of a-z, 0-9 or -"})
	}
	if r.Qty < 1 || r.Qty > c.MaxQty {
		out = append(out, httpapi.FieldError{Field: "qty", Problem: "must be between 1 and the configured maximum"})
	}
	if r.UnitCents < 1 {
		out = append(out, httpapi.FieldError{Field: "unit_cents", Problem: "must be positive"})
	}
	return out
}

// Input maps a validated request to the domain input.
func (r CreateRequest) Input() PlaceInput {
	return PlaceInput{SKU: kernel.SKU(r.SKU), Qty: r.Qty, Unit: kernel.Cents(r.UnitCents)}
}

// Response is the response DTO: the JSON contract with clients. It is mapped
// from Order by NewResponse, so renaming a domain field does not change the
// wire format.
type Response struct {
	ID         int64  `json:"id"`
	SKU        string `json:"sku"`
	Qty        int    `json:"qty"`
	TotalCents int64  `json:"total_cents"`
}

// NewResponse maps the domain type to the DTO.
func NewResponse(o Order) Response {
	return Response{ID: int64(o.ID), SKU: string(o.SKU), Qty: o.Qty, TotalCents: int64(o.Total)}
}

// Placer is what the handler needs from the orders facade.
type Placer interface {
	PlaceOrder(ctx context.Context, in PlaceInput) (Order, error)
}

// CreateHandler is the inbound HTTP adapter for "place an order": decode the
// request DTO, validate it, map it to the domain input, call the facade, map
// the result to the response DTO. statusOf turns an error of PlaceOrder into
// a status code and a stable error code; the main package supplies it,
// because it alone knows the errors of every business area.
func CreateHandler(svc Placer, c Config, maxBody int, statusOf func(error) (int, string)) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req CreateRequest
		if !httpapi.DecodeJSON(w, r, maxBody, &req) {
			return
		}
		if problems := req.Validate(c); len(problems) > 0 {
			httpapi.WriteError(w, http.StatusUnprocessableEntity, "validation_failed", problems...)
			return
		}
		o, err := svc.PlaceOrder(r.Context(), req.Input())
		if err != nil {
			status, code := statusOf(err)
			httpapi.WriteError(w, status, code)
			return
		}
		httpapi.WriteJSON(w, http.StatusCreated, NewResponse(o))
	})
}
