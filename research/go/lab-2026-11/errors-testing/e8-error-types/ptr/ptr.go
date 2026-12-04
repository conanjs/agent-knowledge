// Package ptr makes the value/pointer mix-up with a pointer-receiver error type: vet catches it.
package ptr

import (
	"errors"
	"fmt"
)

type QuotaError struct{ Used, Limit int }

func (e *QuotaError) Error() string { return fmt.Sprintf("quota: %d of %d used", e.Used, e.Limit) }

func IsQuota(err error) bool {
	var q QuotaError // should be *QuotaError
	return errors.As(err, &q)
}
