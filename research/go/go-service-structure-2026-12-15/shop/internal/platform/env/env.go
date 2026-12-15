// Package env reads configuration values through a lookup function and
// collects every problem it finds, so that start-up can report all of them in
// one error. It never calls os.Getenv itself: the composition root passes
// os.LookupEnv, and a test passes a function over a map.
package env

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"time"
)

// Lookup has the shape of os.LookupEnv: the value, and whether it is set.
type Lookup func(key string) (string, bool)

// Map turns a map into a Lookup, for tests.
func Map(m map[string]string) Lookup {
	return func(k string) (string, bool) { v, ok := m[k]; return v, ok }
}

// Reader reads variables under one name prefix and records every error.
// Readers made with Sub share the error list of the Reader they came from.
type Reader struct {
	lookup Lookup
	prefix string
	errs   *[]error
}

// NewReader returns a Reader with no prefix.
func NewReader(lookup Lookup) *Reader { return &Reader{lookup: lookup, errs: new([]error)} }

// Sub returns a Reader whose names start with prefix: the owner's group.
func (r *Reader) Sub(prefix string) *Reader {
	return &Reader{lookup: r.lookup, prefix: r.prefix + prefix, errs: r.errs}
}

// Errorf records a problem with the variable name (prefix added).
func (r *Reader) Errorf(name, format string, args ...any) {
	*r.errs = append(*r.errs, fmt.Errorf("%s%s: %s", r.prefix, name, fmt.Sprintf(format, args...)))
}

// Err returns every recorded problem joined into one error, or nil.
func (r *Reader) Err() error { return errors.Join(*r.errs...) }

func (r *Reader) get(name string) (string, bool) {
	v, ok := r.lookup(r.prefix + name)
	return v, ok && v != ""
}

// String returns the variable, or def when it is unset or empty.
func (r *Reader) String(name, def string) string {
	if v, ok := r.get(name); ok {
		return v
	}
	return def
}

// Required returns the variable and records an error when it is unset or empty.
func (r *Reader) Required(name string) string {
	v, ok := r.get(name)
	if !ok {
		r.Errorf(name, "required, but not set")
	}
	return v
}

// Int returns the variable as an int, or def when unset.
func (r *Reader) Int(name string, def int) int {
	v, ok := r.get(name)
	if !ok {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		r.Errorf(name, "not an integer: %q", v)
		return def
	}
	return n
}

// Duration returns the variable parsed by time.ParseDuration, or def when unset.
func (r *Reader) Duration(name string, def time.Duration) time.Duration {
	v, ok := r.get(name)
	if !ok {
		return def
	}
	d, err := time.ParseDuration(v)
	if err != nil {
		r.Errorf(name, "not a duration such as 500ms or 2s: %q", v)
		return def
	}
	return d
}

// URL returns a required absolute http or https URL as a string.
func (r *Reader) URL(name string) string {
	v, ok := r.get(name)
	if !ok {
		r.Errorf(name, "required, but not set")
		return ""
	}
	u, err := url.Parse(v)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		r.Errorf(name, "not an absolute http(s) URL")
		return ""
	}
	return v
}

// Secret returns a required variable wrapped so that it cannot be printed.
// The error for a missing or empty secret never contains a value.
func (r *Reader) Secret(name string) Secret {
	v, ok := r.get(name)
	if !ok {
		r.Errorf(name, "required, but not set")
	}
	return NewSecret(v)
}
