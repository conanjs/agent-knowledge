package main

import (
	"bytes"
	"compress/gzip"
	"errors"
	"fmt"
	"io"
)

// sink accepts at most quota bytes, then fails.
type sink struct {
	buf   bytes.Buffer
	quota int
}

func (s *sink) Write(p []byte) (int, error) {
	if s.buf.Len()+len(p) > s.quota {
		n := s.quota - s.buf.Len()
		s.buf.Write(p[:n])
		return n, errors.New("sink: quota exceeded")
	}
	return s.buf.Write(p)
}

// deferredAway drops the Close error, as `defer zw.Close()` does.
func deferredAway(w io.Writer, data []byte) error {
	zw := gzip.NewWriter(w)
	defer zw.Close()
	_, err := zw.Write(data)
	return err
}

func named(w io.Writer, data []byte) (err error) {
	zw := gzip.NewWriter(w)
	defer func() {
		if cerr := zw.Close(); cerr != nil && err == nil {
			err = fmt.Errorf("close gzip: %w", cerr)
		}
	}()
	_, err = zw.Write(data)
	return err
}

func readBack(b []byte) (int, error) {
	zr, err := gzip.NewReader(bytes.NewReader(b))
	if err != nil {
		return 0, err
	}
	out, err := io.ReadAll(zr)
	return len(out), err
}

func main() {
	data := bytes.Repeat([]byte("a"), 1000)
	for _, quota := range []int{10, 1 << 20} {
		s1 := &sink{quota: quota}
		err1 := deferredAway(s1, data)
		n1, rerr1 := readBack(s1.buf.Bytes())
		s2 := &sink{quota: quota}
		err2 := named(s2, data)
		fmt.Printf("quota=%d deferred-away: err=%v sink=%d bytes, read back %d bytes err=%v | named: err=%v sink=%d bytes\n",
			quota, err1, s1.buf.Len(), n1, rerr1, err2, s2.buf.Len())
	}
}
