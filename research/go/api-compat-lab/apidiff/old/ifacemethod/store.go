// Package ifacemethod: an exported interface gains a method.
package ifacemethod

// Store reads values.
type Store interface {
	Get(key string) (string, error)
}
