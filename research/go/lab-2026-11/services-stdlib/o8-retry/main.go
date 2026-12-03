// GB-O8: a retry loop that retries only idempotent requests, waits a capped exponential
// backoff with full jitter, builds a fresh request (and body) per attempt, and stops at the
// caller's deadline. The server fails the first two attempts of each path with 503.
package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"time"
)

const (
	maxAttempts = 4
	baseDelay   = 20 * time.Millisecond
	maxDelay    = 200 * time.Millisecond
)

func idempotent(req *http.Request) bool {
	switch req.Method {
	case http.MethodGet, http.MethodHead, http.MethodOptions, http.MethodTrace, http.MethodPut, http.MethodDelete:
		return true
	}
	return req.Header.Get("Idempotency-Key") != ""
}

func retryableStatus(code int) bool {
	return code == http.StatusTooManyRequests || code == http.StatusBadGateway ||
		code == http.StatusServiceUnavailable || code == http.StatusGatewayTimeout
}

// backoff: "full jitter", a random wait in [0, min(maxDelay, baseDelay·2^attempt)).
func backoff(attempt int) time.Duration {
	return rand.N(min(maxDelay, baseDelay<<attempt))
}

// do sends the request built by newReq until it succeeds, fails for good, or ctx ends.
func do(ctx context.Context, c *http.Client, newReq func(context.Context) (*http.Request, error)) (*http.Response, []time.Duration, error) {
	var waits []time.Duration
	for attempt := 0; ; attempt++ {
		req, err := newReq(ctx) // a fresh request, with a fresh body, for every attempt
		if err != nil {
			return nil, waits, err
		}
		resp, err := c.Do(req)
		retry := idempotent(req) && attempt+1 < maxAttempts &&
			((err != nil && ctx.Err() == nil) || (err == nil && retryableStatus(resp.StatusCode)))
		if !retry {
			return resp, waits, err
		}
		if resp != nil {
			io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
			resp.Body.Close()
		}
		d := backoff(attempt)
		if dl, ok := ctx.Deadline(); ok && time.Until(dl) < d {
			return nil, waits, fmt.Errorf("giving up after %d attempts: next wait %v passes the deadline: %w",
				attempt+1, d.Round(time.Millisecond), context.DeadlineExceeded)
		}
		waits = append(waits, d.Round(time.Millisecond))
		select {
		case <-time.After(d):
		case <-ctx.Done():
			return nil, waits, ctx.Err()
		}
	}
}

func main() {
	var mu sync.Mutex
	attempts := map[string]int{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		mu.Lock()
		attempts[r.URL.Path]++
		n := attempts[r.URL.Path]
		mu.Unlock()
		if n <= 2 || r.URL.Path == "/down" {
			http.Error(w, "busy", http.StatusServiceUnavailable)
			return
		}
		fmt.Fprintf(w, "ok, body %q", body)
	}))
	defer srv.Close()
	client := &http.Client{Timeout: 2 * time.Second}

	cases := []struct {
		name, method, path, key string
		deadline                time.Duration
	}{
		{"GET", "GET", "/get", "", time.Second},
		{"PUT with a body", "PUT", "/put", "", time.Second},
		{"POST, no Idempotency-Key", "POST", "/post", "", time.Second},
		{"POST with Idempotency-Key", "POST", "/post-key", "order-7", time.Second},
		{"GET, server stays down, 60 ms deadline", "GET", "/down", "", 60 * time.Millisecond},
	}
	for _, tc := range cases {
		ctx, cancel := context.WithTimeout(context.Background(), tc.deadline)
		t0 := time.Now()
		resp, waits, err := do(ctx, client, func(ctx context.Context) (*http.Request, error) {
			req, err := http.NewRequestWithContext(ctx, tc.method, srv.URL+tc.path, strings.NewReader("qty=2"))
			if err == nil && tc.key != "" {
				req.Header.Set("Idempotency-Key", tc.key)
			}
			return req, err
		})
		elapsed := time.Since(t0).Round(time.Millisecond)
		cancel()
		mu.Lock()
		n := attempts[tc.path]
		mu.Unlock()
		result := ""
		if err != nil {
			result = "error: " + err.Error()
			if errors.Is(err, context.DeadlineExceeded) {
				result += " (errors.Is DeadlineExceeded: true)"
			}
		} else {
			b, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			result = fmt.Sprintf("%d %s", resp.StatusCode, strings.TrimSpace(string(b)))
		}
		fmt.Printf("%-40s attempts at server=%d waits=%v elapsed=%v -> %s\n", tc.name, n, waits, elapsed, result)
	}
}
