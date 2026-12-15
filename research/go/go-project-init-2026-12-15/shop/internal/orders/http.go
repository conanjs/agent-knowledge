package orders

// Response is the transport DTO: the JSON contract with clients. It is
// mapped from Order by NewResponse, so renaming a domain field does not
// change the wire format.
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
