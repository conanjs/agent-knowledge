package main

import (
	"crypto/fips140"
	"testing"
)

func TestMode(t *testing.T) {
	t.Logf("Enabled=%v Version=%q", fips140.Enabled(), fips140.Version())
}
