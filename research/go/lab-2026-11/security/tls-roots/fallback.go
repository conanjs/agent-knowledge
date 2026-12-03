//go:build fallback

package main

// Embeds a Mozilla-derived root bundle that crypto/x509 uses only when the system has none.
import _ "golang.org/x/crypto/x509roots/fallback"
