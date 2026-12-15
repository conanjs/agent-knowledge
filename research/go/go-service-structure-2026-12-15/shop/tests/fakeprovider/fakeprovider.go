// Package fakeprovider imitates the external payment provider for tests and
// for the lab: it counts calls and charges, can answer slowly, can lose the
// first responses after charging, and honours the Idempotency-Key header.
package fakeprovider

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"
)

// Provider is the fake. Set the fields before serving.
type Provider struct {
	Limit         int64         // amounts above it are declined with 402
	Delay         time.Duration // sleep before answering
	LoseResponses int           // charge, then answer 503, for this many first requests

	mu       sync.Mutex
	calls    int
	charges  int
	seen     map[string]string // idempotency key -> charge ID
	lastKey  string
	lastAuth string
}

// Counts returns how many requests arrived and how many charges were made.
func (p *Provider) Counts() (calls, charges int) {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.calls, p.charges
}

// LastHeaders returns the Idempotency-Key and whether an Authorization header came with the last request.
func (p *Provider) LastHeaders() (key string, hasAuth bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.lastKey, p.lastAuth != ""
}

// ServeHTTP handles POST /v1/charges.
func (p *Provider) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost || r.URL.Path != "/v1/charges" {
		http.NotFound(w, r)
		return
	}
	var req struct {
		AmountMinor int64  `json:"amount_minor"`
		Currency    string `json:"currency"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":{"code":"bad_request"}}`, http.StatusBadRequest)
		return
	}
	if p.Delay > 0 {
		select {
		case <-time.After(p.Delay):
		case <-r.Context().Done():
			return
		}
	}
	key := r.Header.Get("Idempotency-Key")
	p.mu.Lock()
	p.calls++
	call := p.calls
	p.lastKey, p.lastAuth = key, r.Header.Get("Authorization")
	if p.seen == nil {
		p.seen = map[string]string{}
	}
	w.Header().Set("Content-Type", "application/json")
	if req.AmountMinor > p.Limit {
		p.mu.Unlock()
		w.WriteHeader(http.StatusPaymentRequired)
		fmt.Fprint(w, `{"error":{"code":"card_declined","message":"The card was declined."}}`)
		return
	}
	id, repeat := p.seen[key]
	if key == "" || !repeat {
		p.charges++
		id = fmt.Sprintf("ch_%d", p.charges)
		if key != "" {
			p.seen[key] = id
		}
	}
	lose := call <= p.LoseResponses
	p.mu.Unlock()
	if lose { // the charge happened, the answer does not arrive
		w.WriteHeader(http.StatusServiceUnavailable)
		fmt.Fprint(w, `{"error":{"code":"unavailable"}}`)
		return
	}
	json.NewEncoder(w).Encode(map[string]string{"id": id, "status": "succeeded"})
}
