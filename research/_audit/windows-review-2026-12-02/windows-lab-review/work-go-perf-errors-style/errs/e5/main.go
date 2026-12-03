package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"time"
)

func fetch(ctx context.Context, c *http.Client, url string) error {
	req, _ := http.NewRequestWithContext(ctx, "GET", url, nil)
	resp, err := c.Do(req)
	if err != nil {
		return fmt.Errorf("fetch price: %w", err)
	}
	resp.Body.Close()
	return nil
}

func show(name string, err error) {
	var ue interface{ Timeout() bool }
	to := errors.As(err, &ue) && ue.Timeout()
	fmt.Printf("%s: %v\n  ==DE=%v isDE=%v ==C=%v isC=%v Timeout()=%v\n", name, err,
		err == context.DeadlineExceeded, errors.Is(err, context.DeadlineExceeded),
		err == context.Canceled, errors.Is(err, context.Canceled), to)
}

func main() {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-time.After(2 * time.Second):
		case <-r.Context().Done():
		}
	}))
	defer srv.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	show("deadline", fetch(ctx, http.DefaultClient, srv.URL))
	cancel()
	ctx2, cancel2 := context.WithCancel(context.Background())
	go func() { time.Sleep(50 * time.Millisecond); cancel2() }()
	show("cancel", fetch(ctx2, http.DefaultClient, srv.URL))
	show("client timeout", fetch(context.Background(), &http.Client{Timeout: 50 * time.Millisecond}, srv.URL))
	l, _ := net.Listen("tcp", "127.0.0.1:0")
	addr := l.Addr().String()
	l.Close()
	show("refused", fetch(context.Background(), http.DefaultClient, "http://"+addr))
}
