package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/elliptic"
	"crypto/hkdf"
	"crypto/md5"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha1"
	"crypto/sha256"
	"fmt"
	"os"
)

func try(name string, f func() error) {
	defer func() {
		if r := recover(); r != nil {
			fmt.Printf("%-28s PANIC: %v\n", name, r)
		}
	}()
	err := f()
	fmt.Printf("%-28s err=%v\n", name, err)
}

func main() {
	fmt.Println("GODEBUG=", os.Getenv("GODEBUG"))
	try("md5.Sum", func() error { md5.Sum([]byte("x")); return nil })
	try("sha1.Sum", func() error { sha1.Sum([]byte("x")); return nil })
	try("sha256.Sum256", func() error { sha256.Sum256([]byte("x")); return nil })
	key := make([]byte, 32)
	block, _ := aes.NewCipher(key)
	try("cipher.NewGCM", func() error { _, err := cipher.NewGCM(block); return err })
	try("cipher.NewGCMWithRandomNonce", func() error {
		a, err := cipher.NewGCMWithRandomNonce(block)
		if err == nil {
			a.Seal(nil, nil, []byte("m"), nil)
		}
		return err
	})
	try("rsa.GenerateKey 1024", func() error { _, err := rsa.GenerateKey(rand.Reader, 1024); return err })
	try("rsa.GenerateKey 2048", func() error { _, err := rsa.GenerateKey(rand.Reader, 2048); return err })
	try("ed25519.GenerateKey", func() error { _, _, err := ed25519.GenerateKey(rand.Reader); return err })
	try("ecdsa P-256", func() error { _, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader); return err })
	try("ecdh.X25519", func() error { _, err := ecdh.X25519().GenerateKey(rand.Reader); return err })
	try("ecdh.P256", func() error { _, err := ecdh.P256().GenerateKey(rand.Reader); return err })
	try("pbkdf2 salt 8 bytes", func() error {
		_, err := pbkdf2.Key(sha256.New, "password", make([]byte, 8), 1000, 32)
		return err
	})
	try("pbkdf2 salt 16 bytes", func() error {
		_, err := pbkdf2.Key(sha256.New, "password", make([]byte, 16), 1000, 32)
		return err
	})
	try("hkdf", func() error { _, err := hkdf.Key(sha256.New, key, nil, "info", 32); return err })
}
