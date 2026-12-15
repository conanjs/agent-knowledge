// Package provider is the HTTP client of the external payment provider. It
// is private to the payments area (it sits under payments/internal/), and
// its request and response structs are the provider's contract, not the
// shop's: nothing outside payments sees them.
package provider

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
)

// chargeRequest and chargeResponse are provider DTOs.
type chargeRequest struct {
	AmountMinor int64  `json:"amount_minor"`
	Currency    string `json:"currency"`
}

type chargeResponse struct {
	ID     string `json:"id"`
	Status string `json:"status"`
}

type errorResponse struct {
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

// Error is a response the provider sent with a status of 400 or above.
type Error struct {
	Status int
	Code   string
}

func (e *Error) Error() string { return fmt.Sprintf("provider: status %d, code %q", e.Status, e.Code) }

// Client calls the provider.
type Client struct {
	BaseURL         string
	APIKey          string
	HTTP            *http.Client
	Attempts        int  // total tries for one call, at least 1
	RetryWithoutKey bool // lab only: retry even when the request has no idempotency key
}

// CreateCharge asks the provider to charge amountMinor. A failed attempt
// (network error or status 500 and above) is repeated only when idemKey is
// not empty: the key lets the provider recognize the repeat and answer with
// the first result instead of charging again.
func (c *Client) CreateCharge(ctx context.Context, idemKey string, amountMinor int64) (chargeID string, err error) {
	body, err := json.Marshal(chargeRequest{AmountMinor: amountMinor, Currency: "USD"})
	if err != nil {
		return "", err
	}
	attempts := max(c.Attempts, 1)
	if idemKey == "" && !c.RetryWithoutKey {
		attempts = 1
	}
	for i := 1; ; i++ {
		chargeID, err = c.once(ctx, idemKey, body)
		var perr *Error
		retryable := err != nil && (!errors.As(err, &perr) || perr.Status >= 500)
		if !retryable || i >= attempts || ctx.Err() != nil {
			return chargeID, err
		}
	}
}

func (c *Client) once(ctx context.Context, idemKey string, body []byte) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/v1/charges", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.APIKey)
	if idemKey != "" {
		req.Header.Set("Idempotency-Key", idemKey)
	}
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", err
	}
	if resp.StatusCode >= 400 {
		var e errorResponse
		json.Unmarshal(raw, &e) // a body that is not JSON leaves Code empty
		return "", &Error{Status: resp.StatusCode, Code: e.Error.Code}
	}
	var out chargeResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", fmt.Errorf("provider: unreadable response: %w", err)
	}
	return out.ID, nil
}
