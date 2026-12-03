package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"fmt"
	"strings"

	"golang.org/x/crypto/argon2"
	"golang.org/x/crypto/chacha20poly1305"
)

func xor(a, b []byte) []byte {
	n := min(len(a), len(b))
	out := make([]byte, n)
	for i := range n {
		out[i] = a[i] ^ b[i]
	}
	return out
}

func hashPW(pw []byte) string {
	salt := make([]byte, 16)
	rand.Read(salt)
	key := argon2.IDKey(pw, salt, 2, 19*1024, 1, 32)
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s", argon2.Version, 19*1024, 2, 1,
		base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(key))
}

func verifyPW(pw []byte, enc string) bool {
	parts := strings.Split(enc, "$")
	salt, _ := base64.RawStdEncoding.DecodeString(parts[4])
	want, _ := base64.RawStdEncoding.DecodeString(parts[5])
	got := argon2.IDKey(pw, salt, 2, 19*1024, 1, 32)
	return subtle.ConstantTimeCompare(got, want) == 1
}

func main() {
	key := make([]byte, 32)
	rand.Read(key)
	block, _ := aes.NewCipher(key)

	// nonce reuse with NewGCM
	gcm, _ := cipher.NewGCM(block)
	nonce := make([]byte, 12)
	p1 := []byte("transfer 100 EUR to ")
	p2 := []byte("pay 999 EUR to mallory now")
	c1 := gcm.Seal(nil, nonce, p1, nil)
	c2 := gcm.Seal(nil, nonce, p2, nil)
	fmt.Println("NewGCM NonceSize", gcm.NonceSize(), "Overhead", gcm.Overhead())
	fmt.Println("c1 XOR c2 == p1 XOR p2:", bytes.Equal(xor(c1[:len(p1)], c2[:len(p1)]), xor(p1, p2)))
	rec := xor(xor(c1[:len(p1)], c2[:len(p1)]), p1)
	fmt.Printf("recovered %q\n", rec)

	// random nonce
	aead, _ := cipher.NewGCMWithRandomNonce(block)
	ad := []byte("ad")
	msg := []byte("transfer 100 EUR to account 42")
	s1 := aead.Seal(nil, nil, msg, ad)
	s2 := aead.Seal(nil, nil, msg, ad)
	fmt.Println("RandomNonce NonceSize", aead.NonceSize(), "Overhead", aead.Overhead(), "len(msg)", len(msg), "len(sealed)", len(s1))
	fmt.Println("first 12 bytes differ:", !bytes.Equal(s1[:12], s2[:12]))
	fmt.Println("random-nonce XOR relation:", bytes.Equal(xor(s1[12:12+len(msg)], s2[12:12+len(msg)]), xor(msg, msg)))
	pt, err := aead.Open(nil, nil, s1, ad)
	fmt.Printf("Open %q err=%v\n", pt, err)
	t := bytes.Clone(s1)
	t[20] ^= 1
	_, err = aead.Open(nil, nil, t, ad)
	fmt.Println("Open flipped:", err)
	_, err = aead.Open(nil, nil, s1, []byte("other"))
	fmt.Println("Open other AD:", err)

	x, _ := chacha20poly1305.NewX(key)
	fmt.Println("XChaCha NonceSize", x.NonceSize(), "Overhead", x.Overhead())

	h1 := hashPW([]byte("correct horse"))
	h2 := hashPW([]byte("correct horse"))
	fmt.Println("argon2id", h1[:31]+"...", "len", len(h1), "differs", h1 != h2)
	fmt.Println("verify right", verifyPW([]byte("correct horse"), h1), "wrong", verifyPW([]byte("wrong"), h1))
}
