// Package bad holds error strings in the style that staticcheck ST1005 reports.
package bad

import (
	"errors"
	"fmt"
)

var ErrMissing = errors.New("Config file missing.")

func Load(err error) error {
	return fmt.Errorf("Failed to load config: %w", err)
}
