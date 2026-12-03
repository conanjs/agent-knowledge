package fipstest

import (
	"crypto/md5"
	"crypto/sha256"
	"testing"
)

func TestSHA(t *testing.T) { sha256.Sum256([]byte("x")) }
func TestMD5(t *testing.T) { md5.Sum([]byte("x")) }
