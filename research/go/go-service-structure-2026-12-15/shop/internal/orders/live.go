package orders

import "encoding/json"

// Broadcaster is what orders needs to tell connected clients something. The
// WebSocket hub satisfies it; orders does not import the hub's package.
type Broadcaster interface {
	Broadcast(msg []byte)
}

// placedMessage is the DTO of the live message sent to connected clients.
type placedMessage struct {
	Type    string `json:"type"`
	OrderID int64  `json:"order_id"`
	SKU     string `json:"sku"`
	Qty     int    `json:"qty"`
}

// announcePlaced runs after the commit. It is best effort: a client that is
// not connected at this moment never sees the message.
func (s *Service) announcePlaced(o Order) {
	if s.live == nil {
		return
	}
	msg, err := json.Marshal(placedMessage{Type: "order_placed", OrderID: int64(o.ID), SKU: string(o.SKU), Qty: o.Qty})
	if err != nil {
		return
	}
	s.live.Broadcast(msg)
}
