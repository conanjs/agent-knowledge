package opts

import "testing"

var sink *Server

func TestZero(t *testing.T) {
	t.Logf("options WithRetries(0): %d", NewWithOptions("x", WithRetries(0)).Retries())
	t.Logf("config Retries:0: %d", NewWithConfig("x", Config{Retries: 0}).Retries())
	a := testing.AllocsPerRun(1000, func() { sink = NewWithOptions("x", WithRetries(0)) })
	b := testing.AllocsPerRun(1000, func() { sink = NewWithConfig("x", Config{Retries: 0}) })
	t.Logf("allocs options=%v config=%v", a, b)
}
