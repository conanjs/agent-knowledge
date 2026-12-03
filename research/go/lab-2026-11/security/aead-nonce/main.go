// What reusing a nonce with AES-GCM leaks, and the two ways to avoid managing nonces by hand.
package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"fmt"

	"golang.org/x/crypto/chacha20poly1305"
)

func xor(a, b []byte) []byte {
	out := make([]byte, min(len(a), len(b)))
	for i := range out {
		out[i] = a[i] ^ b[i]
	}
	return out
}

func main() {
	key := make([]byte, 32)
	rand.Read(key)
	block, _ := aes.NewCipher(key)
	gcm, _ := cipher.NewGCM(block)

	p1 := []byte("pay 100 EUR to alice")
	p2 := []byte("pay 999 EUR to mallo")
	nonce := make([]byte, gcm.NonceSize()) // the bug: the same (here all-zero) nonce for every message
	c1 := gcm.Seal(nil, nonce, p1, nil)
	c2 := gcm.Seal(nil, nonce, p2, nil)
	fmt.Println("== cipher.NewGCM, same 12-byte nonce for two messages")
	fmt.Println("c1 XOR c2 == p1 XOR p2:", bytes.Equal(xor(c1[:len(p1)], c2[:len(p2)]), xor(p1, p2)))
	fmt.Printf("attacker who knows p1 recovers p2: %q\n", xor(xor(c1, c2), p1))

	fmt.Println("== cipher.NewGCMWithRandomNonce (Go 1.24): the nonce is drawn inside Seal")
	rnd, _ := cipher.NewGCMWithRandomNonce(block)
	r1 := rnd.Seal(nil, nil, p1, nil)
	r2 := rnd.Seal(nil, nil, p2, nil)
	n := rnd.Overhead() - 16 // bytes of nonce at the front
	fmt.Printf("NonceSize()=%d Overhead()=%d, nonce bytes stored in front: %d\n", rnd.NonceSize(), rnd.Overhead(), n)
	fmt.Println("r1 XOR r2 == p1 XOR p2:", bytes.Equal(xor(r1[n:n+len(p1)], r2[n:n+len(p2)]), xor(p1, p2)))

	fmt.Println("== XChaCha20-Poly1305 (golang.org/x/crypto/chacha20poly1305.NewX)")
	x, _ := chacha20poly1305.NewX(key)
	xn := make([]byte, x.NonceSize())
	rand.Read(xn) // 192 random bits: safe to pick at random for any practical message count
	xc := x.Seal(nil, xn, p1, nil)
	xp, err := x.Open(nil, xn, xc, nil)
	fmt.Printf("NonceSize()=%d Overhead()=%d, sealed %d bytes, Open: %q err=%v\n", x.NonceSize(), x.Overhead(), len(xc), xp, err)
}
