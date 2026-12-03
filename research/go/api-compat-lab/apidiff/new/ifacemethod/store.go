// Package ifacemethod: an exported interface gains a method.
package ifacemethod

// Store reads and writes values.
type Store interface {
	Get(key string) (string, error)
	Put(key, value string) error
}
