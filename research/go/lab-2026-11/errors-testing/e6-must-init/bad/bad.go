// Package bad has a typo in a constant pattern compiled at package initialization.
package bad

import "regexp"

var orderID = regexp.MustCompile(`^ord-([0-9]{6}$`)

func Valid(s string) bool { return orderID.MatchString(s) }
