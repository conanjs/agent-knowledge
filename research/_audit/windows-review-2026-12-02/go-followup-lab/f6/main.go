package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"fmt"
	"regexp"
)

// F6: the behaviours the new learning-path exercises rely on.
func main() {
	re := regexp.MustCompile(`(\w+)@\w+\.com`)
	s := "ann@example.com, bob@test.com"
	fmt.Printf("$1x   -> %q\n", re.ReplaceAllString(s, "$1x"))
	fmt.Printf("${1}x -> %q\n", re.ReplaceAllString(s, "${1}x"))

	key := make([]byte, 32)
	rand.Read(key)
	block, _ := aes.NewCipher(key)
	aead, _ := cipher.NewGCMWithRandomNonce(block)
	msg := []byte("hello")
	a := aead.Seal(nil, nil, msg, nil)
	b := aead.Seal(nil, nil, msg, nil)
	fmt.Printf("NonceSize=%d Overhead=%d len(msg)=%d len(sealed)=%d same=%v\n",
		aead.NonceSize(), aead.Overhead(), len(msg), len(a), bytes.Equal(a, b))
}
