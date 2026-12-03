// Package structfield builds the library struct with keyed and unkeyed literals.
package structfield

import "example.com/api/structfield"

// Keyed names the field.
var Keyed = structfield.Config{Addr: "localhost:1"}

// Unkeyed lists the values in field order.
var Unkeyed = structfield.Config{"localhost:1"}
