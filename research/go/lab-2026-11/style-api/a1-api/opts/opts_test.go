package opts

import (
	"testing"
	"time"
)

var sink *Server

func TestAllocs(t *testing.T) {
	a := testing.AllocsPerRun(1000, func() { sink = NewWithOptions("x", WithTimeout(time.Second), WithRetries(0)) })
	b := testing.AllocsPerRun(1000, func() { sink = NewWithConfig("x", Config{Timeout: time.Second, Retries: 0}) })
	t.Logf("allocs per constructor: options=%v config=%v", a, b)
	t.Logf("Retries asked 0: options gives %d, config gives %d",
		NewWithOptions("x", WithRetries(0)).Retries(), NewWithConfig("x", Config{Retries: 0}).Retries())
}
