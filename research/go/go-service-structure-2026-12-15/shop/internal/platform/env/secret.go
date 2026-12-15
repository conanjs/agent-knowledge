package env

import "log/slog"

// Redacted is what every printing path shows in place of a secret.
const Redacted = "[REDACTED]"

// Secret holds a value that must not reach logs or responses. The value sits
// behind a pointer: fmt prints a pointer field as an address, so even a
// struct that keeps a Secret in an unexported field (where fmt cannot call
// String) does not print the value. Reveal is the only way to read it.
type Secret struct{ v *string }

// NewSecret wraps v.
func NewSecret(v string) Secret { return Secret{v: &v} }

// Reveal returns the value. Call it only where the value is used.
func (s Secret) Reveal() string {
	if s.v == nil {
		return ""
	}
	return *s.v
}

// IsZero reports whether the secret is empty.
func (s Secret) IsZero() bool { return s.v == nil || *s.v == "" }

// String covers %v, %+v, %s and %q; GoString covers %#v.
func (s Secret) String() string   { return Redacted }
func (s Secret) GoString() string { return Redacted }

// LogValue covers log/slog when the Secret is an attribute value.
func (s Secret) LogValue() slog.Value { return slog.StringValue(Redacted) }

// MarshalText covers encoding/json (and slog's JSON handler for a struct
// that contains a Secret).
func (s Secret) MarshalText() ([]byte, error) { return []byte(Redacted), nil }
