// e3-close-errors: a buffering writer reports its last write only from Close.
package main

import (
	"bytes"
	"compress/gzip"
	"errors"
	"fmt"
	"io"
)

// quotaSink accepts limit bytes, then fails every write, like a full disk or a dropped upload.
type quotaSink struct {
	buf   bytes.Buffer
	limit int
}

func (s *quotaSink) Write(p []byte) (int, error) {
	if s.buf.Len()+len(p) > s.limit {
		return 0, errors.New("sink: quota exceeded")
	}
	return s.buf.Write(p)
}

func compressDefer(w io.Writer, data []byte) error {
	zw := gzip.NewWriter(w)
	defer zw.Close() // the error of the final flush and footer is dropped
	_, err := zw.Write(data)
	return err
}

func compressNamed(w io.Writer, data []byte) (err error) {
	zw := gzip.NewWriter(w)
	defer func() {
		if cerr := zw.Close(); cerr != nil && err == nil {
			err = fmt.Errorf("close gzip: %w", cerr)
		}
	}()
	_, err = zw.Write(data)
	return err
}

func compressJoin(w io.Writer, data []byte) error {
	zw := gzip.NewWriter(w)
	_, werr := zw.Write(data)
	return errors.Join(werr, zw.Close())
}

func readBack(b []byte) string {
	zr, err := gzip.NewReader(bytes.NewReader(b))
	if err != nil {
		return "gzip.NewReader: " + err.Error()
	}
	out, err := io.ReadAll(zr)
	if err != nil {
		return fmt.Sprintf("read %d bytes, then: %v", len(out), err)
	}
	return fmt.Sprintf("read %d bytes, ok", len(out))
}

func main() {
	data := bytes.Repeat([]byte("event=login user=42\n"), 50) // 1000 bytes
	cases := []struct {
		name string
		f    func(io.Writer, []byte) error
	}{
		{"defer zw.Close()", compressDefer},
		{"named result + deferred check", compressNamed},
		{"errors.Join(write, close)", compressJoin},
	}
	for _, limit := range []int{1 << 20, 10} {
		fmt.Printf("sink limit %d bytes:\n", limit)
		for _, c := range cases {
			sink := &quotaSink{limit: limit}
			err := c.f(sink, data)
			fmt.Printf("  %-30s returned %v; sink holds %d bytes; reading back: %s\n",
				c.name, err, sink.buf.Len(), readBack(sink.buf.Bytes()))
		}
	}
}
