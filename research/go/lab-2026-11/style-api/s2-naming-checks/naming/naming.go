// Package naming collects names that Go style checkers report.
package naming

import (
	"errors"
	"fmt"
)

// MAX_RETRIES is written in the style of other languages.
const MAX_RETRIES = 3

// userId mixes the case of the initialism ID.
var userId = 42

// HttpClient mixes the case of the initialism HTTP.
type HttpClient struct {
	baseUrl string
}

// Get uses the receiver name self.
func (self *HttpClient) Get() string { return self.baseUrl }

// Url uses the receiver name this and a mixed-case initialism.
func (this *HttpClient) Url() string { return this.baseUrl }

// ServeHttp uses a third receiver name and a mixed-case initialism.
func (c *HttpClient) ServeHttp() {}

// NotFound is an error variable without the Err prefix.
var NotFound = errors.New("not found")

// ErrClosed follows the convention.
var ErrClosed = errors.New("client closed")

// Load returns a capitalized error string with final punctuation.
func Load() error { return errors.New("Could not load config.") }

// Wrap capitalizes the context it adds.
func Wrap(err error) error { return fmt.Errorf("Load failed: %w", err) }

// UserID reads the package variable.
func UserID() int { return userId + MAX_RETRIES }
