// Package removefunc calls the function that the new version removes.
package removefunc

import "example.com/api/removefunc"

// Sum calls both functions.
func Sum() int { return removefunc.Legacy() + removefunc.Current() }
