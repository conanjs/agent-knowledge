// Package passed is the same rule with the configuration passed in as a value.
package passed

import "errors"

// Config is what this package needs.
type Config struct{ Limit int }

// ErrDeclined is returned above the limit.
var ErrDeclined = errors.New("declined")

// Service holds its own copy of the configuration.
type Service struct{ cfg Config }

// New returns a Service.
func New(c Config) Service { return Service{cfg: c} }

// Authorize reads the limit from the value it was built with.
func (s Service) Authorize(amount int) error {
	if amount > s.cfg.Limit {
		return ErrDeclined
	}
	return nil
}
