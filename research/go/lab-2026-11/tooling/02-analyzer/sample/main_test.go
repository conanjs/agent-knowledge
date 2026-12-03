package main

import (
	"os"
	"testing"
)

func TestMissing(t *testing.T) {
	_, err := os.Stat("/no/such/file")
	if !os.IsNotExist(err) {
		t.Fatal("want a not-exist error")
	}
}
