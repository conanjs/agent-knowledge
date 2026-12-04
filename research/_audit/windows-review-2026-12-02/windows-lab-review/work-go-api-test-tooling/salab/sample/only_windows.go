//go:build windows

package main

import (
	"os"
)

func winCheck(err error) bool { return os.IsNotExist(err) }
