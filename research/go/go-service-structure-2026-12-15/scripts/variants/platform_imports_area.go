package ws

import "example.com/shop/internal/orders"

// A technical package that knows a business area: the compiler accepts it
// (orders does not import ws, so there is no cycle).
var _ = orders.TopicPlaced
