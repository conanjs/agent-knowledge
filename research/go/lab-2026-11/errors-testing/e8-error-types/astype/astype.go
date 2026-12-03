// Package astype makes the same mix-up with errors.AsType: the compiler catches it.
package astype

import (
	"errors"
	"fmt"
)

type QuotaError struct{ Used, Limit int }

func (e *QuotaError) Error() string { return fmt.Sprintf("quota: %d of %d used", e.Used, e.Limit) }

func IsQuota(err error) bool {
	_, ok := errors.AsType[QuotaError](err) // should be *QuotaError
	return ok
}
