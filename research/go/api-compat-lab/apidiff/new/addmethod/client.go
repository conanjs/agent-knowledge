// Package addmethod: an exported struct type gains a method.
package addmethod

// Client sends requests.
type Client struct{}

// Do sends one request.
func (Client) Do() error { return nil }

// Close releases the client.
func (Client) Close() error { return nil }
