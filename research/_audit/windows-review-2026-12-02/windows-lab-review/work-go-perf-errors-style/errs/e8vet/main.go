package main

import (
	"errors"
	"fmt"
)

type QuotaError struct{ Used int }

func (e *QuotaError) Error() string { return "quota" }

func main() {
	var q QuotaError
	fmt.Println(errors.As(fmt.Errorf("x"), q))
}
