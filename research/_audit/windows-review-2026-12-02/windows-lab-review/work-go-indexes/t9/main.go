package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"fmt"
)

// Stage 11 suggestion: seal one message twice with NewGCMWithRandomNonce.
func main() {
	key := make([]byte, 32)
	rand.Read(key)
	block, _ := aes.NewCipher(key)
	aead, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil {
		panic(err)
	}
	msg := []byte("hello")
	a := aead.Seal(nil, nil, msg, nil)
	b := aead.Seal(nil, nil, msg, nil)
	fmt.Printf("NonceSize=%d Overhead=%d len=%d same=%v\n", aead.NonceSize(), aead.Overhead(), len(a), bytes.Equal(a, b))
	pt, err := aead.Open(nil, nil, a, nil)
	fmt.Printf("open=%q err=%v\n", pt, err)
}
