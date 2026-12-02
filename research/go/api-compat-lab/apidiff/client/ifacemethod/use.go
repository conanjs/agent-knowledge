// Package ifacemethod implements the library interface outside the library.
package ifacemethod

import "example.com/api/ifacemethod"

type mem struct{}

func (mem) Get(key string) (string, error) { return key, nil }

// S is a value of the library interface type.
var S ifacemethod.Store = mem{}
