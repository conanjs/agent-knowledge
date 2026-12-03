// e8-error-types: an error type that holds a cause needs Unwrap; a value receiver makes
// both T and *T errors, and errors.As then misses the other form without any warning.
package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
)

// LoadError holds a cause but has no Unwrap method.
type LoadError struct {
	Name string
	Err  error
}

func (e *LoadError) Error() string { return "load " + e.Name + ": " + e.Err.Error() }

// LoadErrorU is the same type with Unwrap.
type LoadErrorU struct {
	Name string
	Err  error
}

func (e *LoadErrorU) Error() string { return "load " + e.Name + ": " + e.Err.Error() }
func (e *LoadErrorU) Unwrap() error { return e.Err }

// RangeError uses a value receiver, so RangeError and *RangeError both implement error.
type RangeError struct{ Min, Max, Got int }

func (e RangeError) Error() string { return fmt.Sprintf("value %d out of range [%d, %d]", e.Got, e.Min, e.Max) }

func checkLow(v int) error {
	if v < 0 {
		return &RangeError{0, 9, v} // one code path returns a pointer
	}
	return nil
}

func checkHigh(v int) error {
	if v > 9 {
		return RangeError{0, 9, v} // another returns a value
	}
	return nil
}

// QuotaError uses a pointer receiver: only *QuotaError is an error.
type QuotaError struct{ Used, Limit int }

func (e *QuotaError) Error() string { return fmt.Sprintf("quota: %d of %d used", e.Used, e.Limit) }

// reserve declares the concrete pointer type as its result, which the Go FAQ advises against.
func reserve(n int) *QuotaError {
	if n > 10 {
		return &QuotaError{n, 10}
	}
	return nil
}

func main() {
	_, cause := os.Open("/missing/catalog.json")
	fmt.Println("no Unwrap:   errors.Is(err, fs.ErrNotExist) =", errors.Is(&LoadError{"catalog", cause}, fs.ErrNotExist))
	fmt.Println("with Unwrap: errors.Is(err, fs.ErrNotExist) =", errors.Is(&LoadErrorU{"catalog", cause}, fs.ErrNotExist))

	var val RangeError
	var ptr *RangeError
	fmt.Println("value receiver, error holds *RangeError: errors.As(err, &val) =", errors.As(checkLow(-1), &val))
	fmt.Println("value receiver, error holds RangeError:  errors.As(err, &ptr) =", errors.As(checkHigh(10), &ptr))

	var err error = reserve(1)
	fmt.Printf("result type *QuotaError, no quota problem: err != nil is %v (%T)\n", err != nil, err)

	q, ok := errors.AsType[*QuotaError](fmt.Errorf("reserve: %w", reserve(12)))
	fmt.Println("pointer receiver: errors.AsType[*QuotaError] =", q, ok)
}
