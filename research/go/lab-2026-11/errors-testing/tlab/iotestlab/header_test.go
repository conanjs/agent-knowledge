package iotestlab

import (
	"errors"
	"strings"
	"testing"
	"testing/iotest"
)

func TestHeader(t *testing.T) {
	const in = "GOLAB-01payload"
	for _, tc := range []struct {
		name string
		f    func(r interface{ Read([]byte) (int, error) }) ([8]byte, error)
	}{} {
		_ = tc
	}
	for _, wrap := range []struct {
		name string
		r    func() interface{ Read([]byte) (int, error) }
	}{
		{"strings.Reader", func() interface{ Read([]byte) (int, error) } { return strings.NewReader(in) }},
		{"iotest.OneByteReader", func() interface{ Read([]byte) (int, error) } { return iotest.OneByteReader(strings.NewReader(in)) }},
		{"iotest.HalfReader", func() interface{ Read([]byte) (int, error) } { return iotest.HalfReader(strings.NewReader(in)) }},
	} {
		_, errB := HeaderBuggy(wrap.r())
		_, errF := HeaderFixed(wrap.r())
		t.Logf("%-22s HeaderBuggy err=%v  HeaderFixed err=%v", wrap.name, errB, errF)
	}
	boom := errors.New("disk on fire")
	_, err := HeaderFixed(iotest.ErrReader(boom))
	t.Logf("iotest.ErrReader: HeaderFixed err=%v errors.Is=%v", err, errors.Is(err, boom))
	if err := iotest.TestReader(strings.NewReader(in), []byte(in)); err != nil {
		t.Errorf("TestReader: %v", err)
	} else {
		t.Logf("iotest.TestReader(strings.Reader): ok")
	}
}
