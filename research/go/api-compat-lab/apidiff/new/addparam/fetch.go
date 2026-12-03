// Package addparam: an exported function gains a parameter.
package addparam

import "context"

// Fetch returns the body at url.
func Fetch(ctx context.Context, url string) ([]byte, error) { return []byte(url), ctx.Err() }
