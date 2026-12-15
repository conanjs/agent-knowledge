package orders

import "example.com/shop/internal/payments/internal/provider"

// The orders area reaches for the payment provider's client, which is private
// to the payments area.
var _ = provider.Client{}
