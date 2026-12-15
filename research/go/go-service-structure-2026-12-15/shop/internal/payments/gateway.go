package payments

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"net/http"
	"time"

	"example.com/shop/internal/kernel"
	"example.com/shop/internal/payments/internal/provider"
	"example.com/shop/internal/platform/env"
)

// ErrUnavailable is returned when the provider could not be reached, timed
// out or failed, so the outcome of the payment is unknown.
var ErrUnavailable = errors.New("payments: provider unavailable")

// Config is what the payments area needs. Variables: PAYMENTS_PROVIDER_URL,
// PAYMENTS_API_KEY, PAYMENTS_TIMEOUT, PAYMENTS_ATTEMPTS.
type Config struct {
	ProviderURL string
	APIKey      env.Secret
	Timeout     time.Duration // limit for one Authorize call, retries included
	Attempts    int
}

// LoadConfig reads the group; r already carries the owner's prefix.
func LoadConfig(r *env.Reader) Config {
	c := Config{
		ProviderURL: r.URL("PROVIDER_URL"),
		APIKey:      r.Secret("API_KEY"),
		Timeout:     r.Duration("TIMEOUT", 2*time.Second),
		Attempts:    r.Int("ATTEMPTS", 3),
	}
	if c.Timeout <= 0 {
		r.Errorf("TIMEOUT", "must be positive, got %s", c.Timeout)
	}
	if c.Attempts < 1 {
		r.Errorf("ATTEMPTS", "must be at least 1, got %d", c.Attempts)
	}
	return c
}

// Gateway authorizes amounts through the external provider.
type Gateway struct {
	client  *provider.Client
	timeout time.Duration
	noKey   bool
}

// NewGateway builds the provider client from the area's own Config.
func NewGateway(c Config, hc *http.Client) *Gateway {
	return &Gateway{
		client:  &provider.Client{BaseURL: c.ProviderURL, APIKey: c.APIKey.Reveal(), HTTP: hc, Attempts: c.Attempts},
		timeout: c.Timeout,
	}
}

// LabUnsafeRetries returns a copy that sends no idempotency key and retries
// anyway, for the lab's double-charge comparison.
func (g *Gateway) LabUnsafeRetries() *Gateway {
	cl := *g.client
	cl.RetryWithoutKey = true
	return &Gateway{client: &cl, timeout: g.timeout, noKey: true}
}

// LabNoKey returns a copy that sends no idempotency key (and so never retries).
func (g *Gateway) LabNoKey() *Gateway {
	return &Gateway{client: g.client, timeout: g.timeout, noKey: true}
}

// Authorize charges amount. One idempotency key is made per call and reused
// for every retry of that call. Provider errors are mapped to this package's
// own errors: callers never see a provider type.
func (g *Gateway) Authorize(ctx context.Context, amount kernel.Cents) error {
	ctx, cancel := context.WithTimeout(ctx, g.timeout)
	defer cancel()
	key := ""
	if !g.noKey {
		key = rand.Text()
	}
	_, err := g.client.CreateCharge(ctx, key, int64(amount))
	if err == nil {
		return nil
	}
	var perr *provider.Error
	if errors.As(err, &perr) && perr.Status == http.StatusPaymentRequired {
		return ErrDeclined
	}
	return fmt.Errorf("%w: %v", ErrUnavailable, err)
}
