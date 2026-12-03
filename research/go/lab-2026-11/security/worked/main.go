// Worked example for crypto-and-tls.md: AES-GCM with a random nonce, an argon2id
// password hash, and the parameters a default Go TLS client and server negotiate.
package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/subtle"
	"crypto/tls"
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"

	"golang.org/x/crypto/argon2"
)

func must[T any](v T, err error) T {
	if err != nil {
		panic(err)
	}
	return v
}

// OWASP minimum for argon2id: m=19 MiB, t=2, p=1.
const (
	argonTime    = 2
	argonMemory  = 19 * 1024 // KiB
	argonThreads = 1
	argonKeyLen  = 32
)

var b64 = base64.RawStdEncoding

func hashPassword(pw string) string {
	salt := make([]byte, 16)
	rand.Read(salt)
	key := argon2.IDKey([]byte(pw), salt, argonTime, argonMemory, argonThreads, argonKeyLen)
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, argonMemory, argonTime, argonThreads, b64.EncodeToString(salt), b64.EncodeToString(key))
}

func verifyPassword(pw, encoded string) bool {
	parts := strings.Split(encoded, "$") // "", "argon2id", "v=19", "m=..,t=..,p=..", salt, key
	var m, t uint32
	var p uint8
	fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &m, &t, &p)
	salt := must(b64.DecodeString(parts[4]))
	want := must(b64.DecodeString(parts[5]))
	got := argon2.IDKey([]byte(pw), salt, t, m, p, uint32(len(want)))
	return subtle.ConstantTimeCompare(got, want) == 1
}

func main() {
	fmt.Println("== (a) AES-256-GCM, nonce chosen by the library (cipher.NewGCMWithRandomNonce)")
	key := make([]byte, 32)
	rand.Read(key)
	block := must(aes.NewCipher(key))
	aead := must(cipher.NewGCMWithRandomNonce(block))
	msg := []byte("transfer 100 EUR to account 42")
	ad := []byte("order-7") // authenticated, not encrypted
	ct := aead.Seal(nil, nil, msg, ad)
	fmt.Printf("plaintext %d bytes -> sealed %d bytes (NonceSize()=%d, Overhead()=%d)\n",
		len(msg), len(ct), aead.NonceSize(), aead.Overhead())
	pt, err := aead.Open(nil, nil, ct, ad)
	fmt.Printf("Open: %q, err=%v\n", pt, err)
	ct2 := aead.Seal(nil, nil, msg, ad)
	fmt.Printf("same message sealed twice, first 12 bytes differ: %v\n", !bytes.Equal(ct[:12], ct2[:12]))
	tampered := bytes.Clone(ct)
	tampered[20] ^= 0x01 // flip one bit of the encrypted message
	_, err = aead.Open(nil, nil, tampered, ad)
	fmt.Printf("Open after flipping 1 bit: err=%v\n", err)
	_, err = aead.Open(nil, nil, ct, []byte("order-8"))
	fmt.Printf("Open with other additional data: err=%v\n", err)

	fmt.Println("== (b) password hash: argon2id, m=19 MiB, t=2, p=1 (golang.org/x/crypto v0.59.0)")
	enc := hashPassword("correct horse battery staple")
	fmt.Println("stored:", enc)
	fmt.Println("stored length:", len(enc))
	fmt.Println("same password hashed again gives another string:", hashPassword("correct horse battery staple") != enc)
	fmt.Println("verify right password:", verifyPassword("correct horse battery staple", enc))
	fmt.Println("verify wrong password:", verifyPassword("correct horse battery stapler", enc))

	fmt.Println("== (c) TLS: httptest.NewTLSServer and its own client, default tls.Config on both sides")
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "hello over %s", tls.VersionName(r.TLS.Version))
	}))
	defer srv.Close()
	resp := must(srv.Client().Get(srv.URL))
	body := must(io.ReadAll(resp.Body))
	resp.Body.Close()
	cs := resp.TLS
	leaf := cs.PeerCertificates[0]
	fmt.Printf("body: %s\n", body)
	fmt.Printf("Version: %s\n", tls.VersionName(cs.Version))
	fmt.Printf("CipherSuite: %s\n", tls.CipherSuiteName(cs.CipherSuite))
	fmt.Printf("CurveID (key exchange): %v (0x%04x)\n", cs.CurveID, uint16(cs.CurveID))
	fmt.Printf("NegotiatedProtocol (ALPN): %q\n", cs.NegotiatedProtocol)
	fmt.Printf("HelloRetryRequest: %v, DidResume: %v\n", cs.HelloRetryRequest, cs.DidResume)
	fmt.Printf("server certificate: %v key, %v signature, DNS names %v, IPs %v\n",
		leaf.PublicKeyAlgorithm, leaf.SignatureAlgorithm, leaf.DNSNames, leaf.IPAddresses)
}
