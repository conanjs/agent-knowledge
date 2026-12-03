// fipslab prints the FIPS 140-3 state of the running binary and tries a set
// of crypto calls, reporting ok, an error or a panic for each. Standard
// library only. No call is timed.
package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/elliptic"
	"crypto/fips140"
	"crypto/hkdf"
	"crypto/md5"
	"crypto/mlkem"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/sha3"
	"fmt"
	"os"
	"runtime/debug"
	"strings"
)

func try(name string, f func() error) {
	defer func() {
		if r := recover(); r != nil {
			fmt.Printf("  %-42s PANIC %v\n", name, r)
		}
	}()
	if err := f(); err != nil {
		fmt.Printf("  %-42s ERROR %v\n", name, err)
		return
	}
	fmt.Printf("  %-42s ok\n", name)
}

func main() {
	fmt.Printf("fips140.Enabled()=%v Enforced()=%v Version()=%q GODEBUG=%q\n",
		fips140.Enabled(), fips140.Enforced(), fips140.Version(), os.Getenv("GODEBUG"))
	if bi, ok := debug.ReadBuildInfo(); ok {
		for _, s := range bi.Settings {
			if s.Key == "GOFIPS140" || s.Key == "DefaultGODEBUG" {
				fmt.Printf("  build setting %s=%s\n", s.Key, s.Value)
			}
		}
	}
	if len(os.Args) > 1 && os.Args[1] == "short" {
		return
	}
	msg := []byte("hello")
	try("md5.Sum", func() error { md5.Sum(msg); return nil })
	try("md5.New().Write", func() error { h := md5.New(); _, err := h.Write(msg); h.Sum(nil); return err })
	try("sha1.Sum", func() error { sha1.Sum(msg); return nil })
	try("sha256.Sum256", func() error { sha256.Sum256(msg); return nil })
	try("sha3.Sum256", func() error { sha3.Sum256(msg); return nil })
	try("rand.Read 32 bytes", func() error { _, err := rand.Read(make([]byte, 32)); return err })
	try("ed25519.GenerateKey+Sign", func() error {
		_, priv, err := ed25519.GenerateKey(nil)
		if err != nil {
			return err
		}
		ed25519.Sign(priv, msg)
		return nil
	})
	try("ed25519 Sign with Options{Context} (Ed25519ctx)", func() error {
		_, priv, _ := ed25519.GenerateKey(nil)
		_, err := priv.Sign(nil, msg, &ed25519.Options{Context: "ctx"})
		return err
	})
	try("ecdsa P-256 GenerateKey+SignASN1", func() error {
		k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
		if err != nil {
			return err
		}
		h := sha256.Sum256(msg)
		_, err = ecdsa.SignASN1(rand.Reader, k, h[:])
		return err
	})
	try("rsa.GenerateKey 1024", func() error { _, err := rsa.GenerateKey(rand.Reader, 1024); return err })
	try("rsa.GenerateKey 2048 + SignPKCS1v15 SHA-256", func() error {
		k, err := rsa.GenerateKey(rand.Reader, 2048)
		if err != nil {
			return err
		}
		h := sha256.Sum256(msg)
		_, err = rsa.SignPKCS1v15(rand.Reader, k, 5, h[:]) // 5 = crypto.SHA256
		return err
	})
	try("ecdh X25519 GenerateKey+ECDH", func() error {
		a, err := ecdh.X25519().GenerateKey(rand.Reader)
		if err != nil {
			return err
		}
		b, _ := ecdh.X25519().GenerateKey(rand.Reader)
		_, err = a.ECDH(b.PublicKey())
		return err
	})
	try("ecdh P-256 GenerateKey+ECDH", func() error {
		a, err := ecdh.P256().GenerateKey(rand.Reader)
		if err != nil {
			return err
		}
		b, _ := ecdh.P256().GenerateKey(rand.Reader)
		_, err = a.ECDH(b.PublicKey())
		return err
	})
	try("mlkem.GenerateKey768+Encapsulate", func() error {
		dk, err := mlkem.GenerateKey768()
		if err != nil {
			return err
		}
		dk.EncapsulationKey().Encapsulate()
		return nil
	})
	try("AES-GCM NewGCM + Seal with caller nonce", func() error {
		b, _ := aes.NewCipher(make([]byte, 32))
		g, err := cipher.NewGCM(b)
		if err != nil {
			return err
		}
		g.Seal(nil, make([]byte, 12), msg, nil)
		return nil
	})
	try("AES-GCM NewGCMWithRandomNonce + Seal", func() error {
		b, _ := aes.NewCipher(make([]byte, 32))
		g, err := cipher.NewGCMWithRandomNonce(b)
		if err != nil {
			return err
		}
		g.Seal(nil, nil, msg, nil)
		return nil
	})
	try("AES-CTR NewCTR", func() error {
		b, _ := aes.NewCipher(make([]byte, 16))
		cipher.NewCTR(b, make([]byte, 16)).XORKeyStream(make([]byte, 5), msg)
		return nil
	})
	try("hkdf.Key SHA-256", func() error { _, err := hkdf.Key(sha256.New, make([]byte, 32), nil, "x", 32); return err })
	try("pbkdf2.Key SHA-256 salt 16 B, 1000 iter", func() error {
		_, err := pbkdf2.Key(sha256.New, "pw", make([]byte, 16), 1000, 32)
		return err
	})
	try("pbkdf2.Key SHA-256 salt 8 B, key 8 B", func() error {
		_, err := pbkdf2.Key(sha256.New, "pw", make([]byte, 8), 1000, 8)
		return err
	})
	try("WithoutEnforcement(md5.New().Write)", func() error {
		var err error
		fips140.WithoutEnforcement(func() { h := md5.New(); _, err = h.Write(msg); h.Sum(nil) })
		return err
	})
	tlsCases()
	_ = strings.TrimSpace
}
