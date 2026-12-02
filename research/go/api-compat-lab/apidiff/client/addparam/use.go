// Package addparam calls the library function.
package addparam

import "example.com/api/addparam"

// Body calls Fetch with one argument.
func Body() ([]byte, error) { return addparam.Fetch("https://example.com/") }
