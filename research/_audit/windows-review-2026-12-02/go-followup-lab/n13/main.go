package main

import (
	"crypto/mldsa"
	"fmt"
)

// N13: sign and verify with crypto/mldsa (Go 1.27).
func main() {
	sk, err := mldsa.GenerateKey(mldsa.MLDSA65())
	if err != nil {
		fmt.Println("GenerateKey:", err)
		return
	}
	msg := []byte("release v1.4.0")
	sig, err := sk.Sign(nil, msg, nil)
	fmt.Println("params", mldsa.MLDSA65(), "sig bytes", len(sig), "err", err)
	fmt.Println("verify:", mldsa.Verify(sk.PublicKey(), msg, sig, nil))
	msg[0] ^= 1
	fmt.Println("verify tampered:", mldsa.Verify(sk.PublicKey(), msg, sig, nil))
}
