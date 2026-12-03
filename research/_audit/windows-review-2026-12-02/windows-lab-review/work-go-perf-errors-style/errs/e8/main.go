package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
)

type NoUnwrap struct{ Err error }

func (e *NoUnwrap) Error() string { return "query: " + e.Err.Error() }

type QueryError struct {
	Query string
	Err   error
}

func (e *QueryError) Error() string { return "query " + e.Query + ": " + e.Err.Error() }
func (e *QueryError) Unwrap() error { return e.Err }

type RangeError struct{ N int }

func (e RangeError) Error() string { return fmt.Sprintf("out of range %d", e.N) }

type QuotaError struct{ Used int }

func (e *QuotaError) Error() string { return "quota" }

func check(fail bool) *QuotaError {
	if fail {
		return &QuotaError{1}
	}
	return nil
}

func main() {
	_, cause := os.Open("/nope")
	var e1 error = &NoUnwrap{cause}
	var e2 error = &QueryError{"q", cause}
	fmt.Println("no Unwrap Is:", errors.Is(e1, fs.ErrNotExist), "with Unwrap Is:", errors.Is(e2, fs.ErrNotExist))
	var e3 error = &RangeError{3}
	var rv RangeError
	fmt.Println("err *RangeError, target RangeError:", errors.As(e3, &rv))
	var e4 error = RangeError{3}
	var rp *RangeError
	fmt.Println("err RangeError, target *RangeError:", errors.As(e4, &rp))
	var err error = check(false)
	fmt.Println("typed nil err != nil:", err != nil)
	if qe, ok := errors.AsType[*QueryError](fmt.Errorf("x: %w", e2)); ok {
		fmt.Println("AsType ok:", qe.Query)
	}
}
