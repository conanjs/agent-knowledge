package main

import (
	"errors"
	"fmt"
	"io"
)

// lineReader returns its data, then a wrapped io.EOF (or plain io.EOF).
type lineReader struct {
	data []byte
	wrap bool
}

func (r *lineReader) Read(p []byte) (int, error) {
	if len(r.data) == 0 {
		if r.wrap {
			return 0, fmt.Errorf("lineReader: %w", io.EOF)
		}
		return 0, io.EOF
	}
	n := copy(p, r.data)
	r.data = r.data[n:]
	return n, nil
}

func main() {
	for _, wrap := range []bool{true, false} {
		b, err := io.ReadAll(&lineReader{data: []byte("hello"), wrap: wrap})
		fmt.Printf("wrap=%v ReadAll data=%q err=%v errors.Is(err, io.EOF)=%v\n", wrap, b, err, errors.Is(err, io.EOF))
	}
}
