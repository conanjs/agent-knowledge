package main

import (
	"bytes"
	"compress/gzip"
	"errors"
	"fmt"
	"io"
)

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

func deferred(w io.Writer, data []byte) error {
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

func joined(w io.Writer, data []byte) error {
	zw := gzip.NewWriter(w)
	_, werr := zw.Write(data)
	return errors.Join(werr, zw.Close())
}

func main() {
	data := bytes.Repeat([]byte("hello gzip "), 91)[:1000]
	for _, q := range []int{10, 1 << 20} {
		for name, f := range map[string]func(io.Writer, []byte) error{"deferred": deferred, "named": named, "joined": joined} {
			s := &sink{quota: q}
			err := f(s, data)
			r, rerr := gzip.NewReader(bytes.NewReader(s.buf.Bytes()))
			var back []byte
			if rerr == nil {
				back, rerr = io.ReadAll(r)
			}
			fmt.Printf("quota=%d %-8s err=%v sinkBytes=%d readBack=%d readErr=%v\n", q, name, err, s.buf.Len(), len(back), rerr)
		}
	}
}
