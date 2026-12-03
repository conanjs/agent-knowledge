package iot

import (
	"errors"
	"io"
	"strings"
	"testing"
	"testing/iotest"
)

func TestHdr(t *testing.T) {
	const in = "HEADER01payload"
	for _, c := range []struct {
		name string
		mk   func() io.Reader
	}{
		{"strings", func() io.Reader { return strings.NewReader(in) }},
		{"OneByte", func() io.Reader { return iotest.OneByteReader(strings.NewReader(in)) }},
		{"Half", func() io.Reader { return iotest.HalfReader(strings.NewReader(in)) }},
	} {
		t.Logf("%s: buggy=%v fixed=%v", c.name, ReadHeaderBuggy(c.mk()), ReadHeaderFixed(c.mk()))
	}
	boom := errors.New("disk on fire")
	err := ReadHeaderFixed(iotest.ErrReader(boom))
	t.Logf("ErrReader: %v errors.Is=%v", err, errors.Is(err, boom))
	if err := iotest.TestReader(strings.NewReader(in), []byte(in)); err != nil {
		t.Fatal(err)
	}
	t.Log("TestReader on strings.Reader: ok")
}
