// Package globalcfg is the rejected option "one package-level configuration
// variable": any code may read it, and a test that needs another value must
// change it for the whole process.
package globalcfg

import "errors"

// C is the process-wide configuration.
var C = struct{ Limit int }{Limit: 1000}

// ErrDeclined is returned above the limit.
var ErrDeclined = errors.New("declined")

// Authorize reads the limit from the global.
func Authorize(amount int) error {
	if amount > C.Limit {
		return ErrDeclined
	}
	return nil
}
