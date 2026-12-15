package payments_test

import (
	"context"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"example.com/shop/internal/payments"
	"example.com/shop/internal/platform/env"
	"example.com/shop/tests/fakeprovider"
)

func gateway(t *testing.T, p *fakeprovider.Provider, timeout time.Duration) *payments.Gateway {
	t.Helper()
	srv := httptest.NewServer(p)
	t.Cleanup(srv.Close)
	return payments.NewGateway(payments.Config{
		ProviderURL: srv.URL, APIKey: env.NewSecret("lab-only-api-key"), Timeout: timeout, Attempts: 3,
	}, srv.Client())
}

func TestApprovedAndDeclined(t *testing.T) {
	p := &fakeprovider.Provider{Limit: 1000}
	g := gateway(t, p, time.Second)
	err := g.Authorize(context.Background(), 300)
	calls, charges := p.Counts()
	key, hasAuth := p.LastHeaders()
	t.Logf("amount 300:  err=%v; provider calls=%d charges=%d; Idempotency-Key sent=%t (%d characters); Authorization sent=%t",
		err, calls, charges, key != "", len(key), hasAuth)
	err = g.Authorize(context.Background(), 5000)
	calls2, charges2 := p.Counts()
	t.Logf("amount 5000: err=%v; errors.Is(err, payments.ErrDeclined)=%t; provider calls for this amount=%d (a 402 is not retried) charges=%d",
		err, errors.Is(err, payments.ErrDeclined), calls2-calls, charges2-charges)
	if !errors.Is(err, payments.ErrDeclined) || strings.Contains(err.Error(), "card_declined") {
		t.Fatalf("want the area's own ErrDeclined without provider text, got %v", err)
	}
}

func TestDeadline(t *testing.T) {
	p := &fakeprovider.Provider{Limit: 1000, Delay: 300 * time.Millisecond}
	g := gateway(t, p, 100*time.Millisecond)
	start := time.Now()
	err := g.Authorize(context.Background(), 300)
	t.Logf("provider answers after 300ms, PAYMENTS_TIMEOUT=100ms: returned after %s; errors.Is(err, payments.ErrUnavailable)=%t; err=%v",
		time.Since(start).Round(10*time.Millisecond), errors.Is(err, payments.ErrUnavailable), err)
	if !errors.Is(err, payments.ErrUnavailable) {
		t.Fatalf("want ErrUnavailable, got %v", err)
	}
}

// The provider makes the charge and then answers 503 once: the response is lost.
func TestRetryAndIdempotencyKey(t *testing.T) {
	run := func(label string, pick func(*payments.Gateway) *payments.Gateway) {
		p := &fakeprovider.Provider{Limit: 1000, LoseResponses: 1}
		g := pick(gateway(t, p, time.Second))
		err := g.Authorize(context.Background(), 300)
		calls, charges := p.Counts()
		t.Logf("%-46s err=%v; provider calls=%d charges=%d", label, err, calls, charges)
	}
	run("retry with an idempotency key:", func(g *payments.Gateway) *payments.Gateway { return g })
	run("retry without a key (unsafe):", (*payments.Gateway).LabUnsafeRetries)
	run("no key, so no retry:", (*payments.Gateway).LabNoKey)
}
