package main

import (
	"os"
	"testing"
)

func TestX(t *testing.T) {
	_, err := os.Open("/nope")
	if !os.IsNotExist(err) {
		t.Fatal(err)
	}
}
