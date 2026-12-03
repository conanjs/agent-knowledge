package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/elliptic"
	"crypto/hkdf"
	"crypto/hmac"
	"crypto/mlkem"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	mrand "math/rand/v2"
	"strings"
)

// zeroReader returns only zero bytes: a "random" source an attacker can predict.
type zeroReader struct{}

func (zeroReader) Read(p []byte) (int, error) { clear(p); return len(p), nil }

func xor(a, b []byte) []byte {
	out := make([]byte, len(a))
	for i := range a {
		out[i] = a[i] ^ b[i]
	}
	return out
}

// randLab: crypto/rand versus a seeded math/rand/v2 generator, and the
// Go 1.26 rule that crypto key generation ignores a caller's reader.
func randLab() {
	t1, t2 := rand.Text(), rand.Text()
	fmt.Printf("rand.Text: len=%d alphabetOK=%v twoCallsDiffer=%v\n",
		len(t1), strings.Trim(t1, "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567") == "", t1 != t2)

	key := make([]byte, 32)
	n, err := rand.Read(key)
	fmt.Printf("rand.Read: n=%d err=%v allZero=%v\n", n, err, bytes.Equal(key, make([]byte, 32)))

	// A "token" from math/rand/v2 with a known seed is reproduced exactly by
	// anyone who knows or guesses the seed.
	tok := func(seed uint64) string {
		r := mrand.New(mrand.NewPCG(seed, 0))
		b := make([]byte, 16)
		for i := range b {
			b[i] = byte(r.Uint32())
		}
		return hex.EncodeToString(b)
	}
	a, b := tok(1764720000), tok(1764720000)
	fmt.Printf("math/rand/v2 PCG token, seed 1764720000: %s; attacker with same seed: %s; equal=%v\n", a, b, a == b)

	// Go 1.26: the rand argument of ecdh GenerateKey is ignored unless
	// GODEBUG=cryptocustomrand=1.
	k1, err1 := ecdh.X25519().GenerateKey(zeroReader{})
	k2, err2 := ecdh.X25519().GenerateKey(zeroReader{})
	check(err1)
	check(err2)
	fmt.Printf("ecdh.X25519().GenerateKey(zeroReader) twice: sameKey=%v\n",
		bytes.Equal(k1.PublicKey().Bytes(), k2.PublicKey().Bytes()))
	_, e1, _ := ed25519.GenerateKey(zeroReader{})
	_, e2, _ := ed25519.GenerateKey(zeroReader{})
	fmt.Printf("ed25519.GenerateKey(zeroReader) twice: sameKey=%v\n", bytes.Equal(e1, e2))
	_, e3, _ := ed25519.GenerateKey(nil)
	_, e4, _ := ed25519.GenerateKey(nil)
	fmt.Printf("ed25519.GenerateKey(nil) twice: sameKey=%v\n", bytes.Equal(e3, e4))
}

// aeadLab: AES-GCM with a reused nonce, and NewGCMWithRandomNonce.
func aeadLab() {
	key := make([]byte, 32)
	rand.Read(key)
	block, err := aes.NewCipher(key)
	check(err)
	gcm, err := cipher.NewGCM(block)
	check(err)
	fmt.Printf("NewGCM: NonceSize=%d Overhead=%d\n", gcm.NonceSize(), gcm.Overhead())

	p1 := []byte("pay 100 EUR to alice, ref 0001")
	p2 := []byte("pay 999 EUR to mallo, ref 6666")
	if len(p1) != len(p2) {
		panic("lengths differ")
	}
	nonce := make([]byte, gcm.NonceSize())
	rand.Read(nonce)
	c1 := gcm.Seal(nil, nonce, p1, nil) // the same nonce...
	c2 := gcm.Seal(nil, nonce, p2, nil) // ...used twice under one key
	body1, body2 := c1[:len(p1)], c2[:len(p2)]
	fmt.Printf("reused nonce: len(c1)=%d (=%d+16 tag)\n", len(c1), len(p1))
	fmt.Printf("reused nonce: c1 XOR c2 == p1 XOR p2: %v\n", bytes.Equal(xor(body1, body2), xor(p1, p2)))
	fmt.Printf("reused nonce: p1 XOR (c1 XOR c2) = %q\n", xor(p1, xor(body1, body2)))

	func() {
		defer func() { fmt.Printf("NewGCM Seal with an 8-byte nonce: panic %q\n", recover()) }()
		gcm.Seal(nil, make([]byte, 8), p1, nil)
	}()

	rn, err := cipher.NewGCMWithRandomNonce(block)
	check(err)
	s1 := rn.Seal(nil, nil, p1, nil)
	s2 := rn.Seal(nil, nil, p2, nil)
	fmt.Printf("NewGCMWithRandomNonce: NonceSize=%d Overhead=%d len(sealed)=%d\n", rn.NonceSize(), rn.Overhead(), len(s1))
	fmt.Printf("NewGCMWithRandomNonce: first 12 bytes differ=%v; body XOR == p1 XOR p2: %v\n",
		!bytes.Equal(s1[:12], s2[:12]), bytes.Equal(xor(s1[12:12+len(p1)], s2[12:12+len(p2)]), xor(p1, p2)))
	out, err := rn.Open(nil, nil, s1, nil)
	fmt.Printf("Open(original): %q err=%v\n", out, err)
	s1[15] ^= 1
	_, err = rn.Open(nil, nil, s1, nil)
	fmt.Printf("Open(one bit flipped): err=%v\n", err)
}

// hmacLab: hmac.Equal, bytes.Equal and subtle.ConstantTimeCompare give the
// same answers; only their timing differs (not measured here).
func hmacLab() {
	key := make([]byte, 32)
	rand.Read(key)
	sign := func(k, msg []byte) []byte {
		m := hmac.New(sha256.New, k)
		m.Write(msg)
		return m.Sum(nil)
	}
	msg := []byte(`{"order":42,"amount":"100.00"}`)
	tag := sign(key, msg)
	fmt.Printf("HMAC-SHA-256 tag length: %d\n", len(tag))

	other := make([]byte, 32)
	rand.Read(other)
	flipFirst := bytes.Clone(tag)
	flipFirst[0] ^= 1
	flipLast := bytes.Clone(tag)
	flipLast[31] ^= 1
	cases := []struct {
		name string
		got  []byte
	}{
		{"same tag", bytes.Clone(tag)},
		{"first byte flipped", flipFirst},
		{"last byte flipped", flipLast},
		{"first 16 bytes only", tag[:16]},
		{"tag plus one byte", append(bytes.Clone(tag), 0)},
		{"empty", []byte{}},
		{"tag from another key", sign(other, msg)},
		{"tag of another message", sign(key, []byte(`{"order":42,"amount":"999.00"}`))},
	}
	for _, c := range cases {
		fmt.Printf("%-24s hmac.Equal=%-5v bytes.Equal=%-5v subtle.ConstantTimeCompare=%d\n",
			c.name, hmac.Equal(c.got, tag), bytes.Equal(c.got, tag), subtle.ConstantTimeCompare(c.got, tag))
	}
	fmt.Printf("nil vs empty: hmac.Equal=%v subtle=%d\n", hmac.Equal(nil, []byte{}), subtle.ConstantTimeCompare(nil, []byte{}))

	// A tag sent as upper-case hex: compare bytes, not strings.
	recv := strings.ToUpper(hex.EncodeToString(tag))
	want := hex.EncodeToString(tag)
	dec, err := hex.DecodeString(recv)
	fmt.Printf("upper-case hex tag: hmac.Equal on hex strings=%v; on decoded bytes=%v (decode err=%v)\n",
		hmac.Equal([]byte(recv), []byte(want)), hmac.Equal(dec, tag), err)
}

// signLab: Ed25519 and ECDSA P-256 signatures.
func signLab() {
	pub, priv, err := ed25519.GenerateKey(nil)
	check(err)
	msg := []byte("release v1.2.3 sha256=4f2c...")
	sig1 := ed25519.Sign(priv, msg)
	sig2 := ed25519.Sign(priv, msg)
	fmt.Printf("ed25519: len(pub)=%d len(priv)=%d len(sig)=%d sameSigTwice=%v verify=%v tampered=%v\n",
		len(pub), len(priv), len(sig1), bytes.Equal(sig1, sig2), ed25519.Verify(pub, msg, sig1),
		ed25519.Verify(pub, append([]byte("X"), msg[1:]...), sig1))

	ek, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	check(err)
	digest := sha256.Sum256(msg)
	a, err := ecdsa.SignASN1(rand.Reader, ek, digest[:])
	check(err)
	b, err := ecdsa.SignASN1(rand.Reader, ek, digest[:])
	check(err)
	other := sha256.Sum256([]byte("release v6.6.6"))
	fmt.Printf("ecdsa P-256: len(sigA)=%d len(sigB)=%d sameSigTwice=%v verifyA=%v verifyB=%v otherDigest=%v\n",
		len(a), len(b), bytes.Equal(a, b), ecdsa.VerifyASN1(&ek.PublicKey, digest[:], a),
		ecdsa.VerifyASN1(&ek.PublicKey, digest[:], b), ecdsa.VerifyASN1(&ek.PublicKey, other[:], a))
	z1, err := ecdsa.SignASN1(zeroReader{}, ek, digest[:])
	check(err)
	z2, err := ecdsa.SignASN1(zeroReader{}, ek, digest[:])
	check(err)
	fmt.Printf("ecdsa SignASN1(zeroReader) twice: sameSig=%v verify=%v\n", bytes.Equal(z1, z2), ecdsa.VerifyASN1(&ek.PublicKey, digest[:], z1))
	raw, err := ek.PublicKey.Bytes() // Go 1.25
	fmt.Printf("ecdsa PublicKey.Bytes: len=%d prefix=0x%02x err=%v\n", len(raw), raw[0], err)
}

// kexLab: crypto/ecdh, HKDF and ML-KEM-768.
func kexLab() {
	for _, c := range []struct {
		name  string
		curve ecdh.Curve
	}{{"X25519", ecdh.X25519()}, {"P-256", ecdh.P256()}} {
		a, _ := c.curve.GenerateKey(rand.Reader)
		b, _ := c.curve.GenerateKey(rand.Reader)
		sa, err1 := a.ECDH(b.PublicKey())
		sb, err2 := b.ECDH(a.PublicKey())
		fmt.Printf("ecdh %s: len(pub)=%d len(secret)=%d sameSecret=%v errs=%v,%v\n",
			c.name, len(a.PublicKey().Bytes()), len(sa), bytes.Equal(sa, sb), err1, err2)
	}
	x, _ := ecdh.X25519().GenerateKey(rand.Reader)
	p, _ := ecdh.P256().GenerateKey(rand.Reader)
	_, err := x.ECDH(p.PublicKey())
	fmt.Printf("ecdh X25519 private with P-256 public: err=%v\n", err)
	bad := make([]byte, 65)
	bad[0] = 4
	_, err = ecdh.P256().NewPublicKey(bad)
	fmt.Printf("ecdh P-256 NewPublicKey(0x04 then zeros): err=%v\n", err)
	zero, err := ecdh.X25519().NewPublicKey(make([]byte, 32))
	fmt.Printf("ecdh X25519 NewPublicKey(32 zero bytes): err=%v\n", err)
	_, err = x.ECDH(zero)
	fmt.Printf("ecdh X25519 ECDH with that key: err=%v\n", err)

	// Derive an encryption key from the shared secret with HKDF (Go 1.24).
	a, _ := ecdh.X25519().GenerateKey(rand.Reader)
	b, _ := ecdh.X25519().GenerateKey(rand.Reader)
	sa, _ := a.ECDH(b.PublicKey())
	sb, _ := b.ECDH(a.PublicKey())
	ka, err1 := hkdf.Key(sha256.New, sa, nil, "cryptolab v1 message key", 32)
	kb, err2 := hkdf.Key(sha256.New, sb, nil, "cryptolab v1 message key", 32)
	kOther, _ := hkdf.Key(sha256.New, sa, nil, "cryptolab v1 mac key", 32)
	fmt.Printf("hkdf.Key: len=%d sameBothSides=%v otherInfoDiffers=%v errs=%v,%v\n",
		len(ka), bytes.Equal(ka, kb), !bytes.Equal(ka, kOther), err1, err2)
	blockA, _ := aes.NewCipher(ka)
	blockB, _ := aes.NewCipher(kb)
	aeadA, _ := cipher.NewGCMWithRandomNonce(blockA)
	aeadB, _ := cipher.NewGCMWithRandomNonce(blockB)
	pt, err := aeadB.Open(nil, nil, aeadA.Seal(nil, nil, []byte("hello from A"), nil), nil)
	fmt.Printf("A seals, B opens with its own derived key: %q err=%v\n", pt, err)

	dk, err := mlkem.GenerateKey768()
	check(err)
	ek := dk.EncapsulationKey()
	shared, ct := ek.Encapsulate()
	got, err := dk.Decapsulate(ct)
	fmt.Printf("mlkem768: len(ek)=%d len(ct)=%d len(shared)=%d sameShared=%v err=%v\n",
		len(ek.Bytes()), len(ct), len(shared), bytes.Equal(shared, got), err)
	ct[100] ^= 1
	got2, err := dk.Decapsulate(ct)
	fmt.Printf("mlkem768 Decapsulate(one bit flipped): err=%v sameShared=%v\n", err, bytes.Equal(shared, got2))
	// The sender encrypts with its key; the receiver tries its (wrong) key.
	sb1, _ := aes.NewCipher(shared)
	sb2, _ := aes.NewCipher(got2)
	senderAEAD, _ := cipher.NewGCMWithRandomNonce(sb1)
	receiverAEAD, _ := cipher.NewGCMWithRandomNonce(sb2)
	_, err = receiverAEAD.Open(nil, nil, senderAEAD.Seal(nil, nil, []byte("hello"), nil), nil)
	fmt.Printf("mlkem768 after the flipped bit, receiver Opens the sender's AEAD message: err=%v\n", err)
	_, err = dk.Decapsulate(ct[:1000])
	fmt.Printf("mlkem768 Decapsulate(1000-byte ciphertext): err=%v\n", err)
}

// pbkdf2Lab: password storage with the standard library's PBKDF2 (Go 1.24).
func pbkdf2Lab() {
	const iter = 600_000
	salt := make([]byte, 16)
	rand.Read(salt)
	dk, err := pbkdf2.Key(sha256.New, "correct horse battery staple", salt, iter, 32)
	check(err)
	stored := fmt.Sprintf("pbkdf2-sha256$%d$%s$%s", iter,
		base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(dk))
	fmt.Printf("stored: %s... (%d chars)\n", stored[:22], len(stored))
	verify := func(pw string) bool {
		got, err := pbkdf2.Key(sha256.New, pw, salt, iter, 32)
		return err == nil && subtle.ConstantTimeCompare(got, dk) == 1
	}
	fmt.Printf("verify right=%v wrong=%v\n", verify("correct horse battery staple"), verify("correct horse battery stapler"))
	salt2 := make([]byte, 16)
	rand.Read(salt2)
	dk2, _ := pbkdf2.Key(sha256.New, "correct horse battery staple", salt2, iter, 32)
	fmt.Printf("same password, new salt: sameKey=%v\n", bytes.Equal(dk, dk2))
	_, err = pbkdf2.Key(sha256.New, "pw", salt, iter, 0)
	fmt.Printf("keyLength 0: err=%v\n", err)
}
