// Package lib has one function that sleeps.
package lib

import "time"

// Backoff waits before a retry.
func Backoff() { time.Sleep(10 * time.Millisecond) }

// Now has no sleep.
func Now() time.Time { return time.Now() }
