// e5-cancel-vs-failure: context errors arrive wrapped; == misses them, errors.Is finds them.
package main

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"time"
)

func fetch(ctx context.Context, url string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return fmt.Errorf("fetch price: %w", err)
	}
	return resp.Body.Close()
}

func classify(err error) string {
	switch {
	case err == nil:
		return "ok"
	case errors.Is(err, context.Canceled):
		return "canceled by the caller: not a failure"
	case errors.Is(err, context.DeadlineExceeded):
		return "timed out: a timeout metric, maybe a retry"
	default:
		return "failure: log it and alert"
	}
}

func main() {
	slow := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-time.After(2 * time.Second):
		case <-r.Context().Done():
		}
	}))
	defer slow.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	err := fetch(ctx, slow.URL)
	fmt.Printf("deadline: %v\n", err)
	fmt.Printf("  wrapped type under our message: %T\n", errors.Unwrap(err))
	fmt.Println("  err == context.DeadlineExceeded:", err == context.DeadlineExceeded)
	fmt.Println("  errors.Is(err, context.DeadlineExceeded):", errors.Is(err, context.DeadlineExceeded))
	fmt.Println("  classify:", classify(err))

	ctx2, cancel2 := context.WithCancel(context.Background())
	go func() { time.Sleep(50 * time.Millisecond); cancel2() }()
	err = fetch(ctx2, slow.URL)
	fmt.Printf("cancel: %v\n", err)
	fmt.Println("  err == context.Canceled:", err == context.Canceled)
	fmt.Println("  errors.Is(err, context.Canceled):", errors.Is(err, context.Canceled))
	fmt.Println("  classify:", classify(err))

	c := &http.Client{Timeout: 50 * time.Millisecond}
	_, err = c.Get(slow.URL)
	fmt.Printf("Client.Timeout: %v\n", err)
	fmt.Println("  errors.Is(err, context.DeadlineExceeded):", errors.Is(err, context.DeadlineExceeded))
	var te interface{ Timeout() bool }
	fmt.Println("  errors.As(err, &te) && te.Timeout():", errors.As(err, &te) && te.Timeout())
	fmt.Println("  classify:", classify(err))

	err = fetch(context.Background(), "http://127.0.0.1:1")
	fmt.Printf("refused: %v\n  classify: %s\n", err, classify(err))

	_, perr := os.Open("/nope/settings.json")
	wrapped := fmt.Errorf("load settings: %w", perr)
	fmt.Println("os.IsNotExist(unwrapped):", os.IsNotExist(perr))
	fmt.Println("os.IsNotExist(wrapped):", os.IsNotExist(wrapped), "  errors.Is(wrapped, fs.ErrNotExist):", errors.Is(wrapped, fs.ErrNotExist))
}
