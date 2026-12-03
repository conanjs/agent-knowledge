package main

import (
	"bytes"
	"crypto/ecdh"
	"crypto/rand"
	"testing"
	"testing/cryptotest"
)

// TestSetGlobalRandom: testing/cryptotest (Go 1.26) makes crypto/rand and the
// key generators deterministic for the duration of one test.
func TestSetGlobalRandom(t *testing.T) {
	draw := func() ([]byte, []byte) {
		k, err := ecdh.X25519().GenerateKey(rand.Reader)
		if err != nil {
			t.Fatal(err)
		}
		b := make([]byte, 16)
		rand.Read(b)
		return k.PublicKey().Bytes(), b
	}
	cryptotest.SetGlobalRandom(t, 1)
	k1, b1 := draw()
	cryptotest.SetGlobalRandom(t, 1)
	k2, b2 := draw()
	cryptotest.SetGlobalRandom(t, 2)
	k3, b3 := draw()
	t.Logf("seed 1 twice: sameKey=%v sameReadBytes=%v; seed 2: sameKey=%v sameReadBytes=%v",
		bytes.Equal(k1, k2), bytes.Equal(b1, b2), bytes.Equal(k1, k3), bytes.Equal(b1, b3))
}
