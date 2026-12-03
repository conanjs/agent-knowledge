// Package variadic: an exported function gains a variadic options parameter.
package variadic

// Option configures Dial.
type Option func(*settings)

type settings struct{ retries int }

// Dial connects to addr.
func Dial(addr string, opts ...Option) error {
	var s settings
	for _, o := range opts {
		o(&s)
	}
	return nil
}
