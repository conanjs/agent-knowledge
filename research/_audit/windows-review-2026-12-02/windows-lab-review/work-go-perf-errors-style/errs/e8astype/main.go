package main

import (
	"errors"
	"fmt"
)

type QuotaError struct{ Used int }

func (e *QuotaError) Error() string { return "quota" }

func main() {
	_, ok := errors.AsType[QuotaError](fmt.Errorf("x"))
	fmt.Println(ok)
}
