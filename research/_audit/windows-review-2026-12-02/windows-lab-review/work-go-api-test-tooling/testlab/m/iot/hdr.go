package iot

import (
	"errors"
	"io"
)

var ErrShort = errors.New("short header")

func ReadHeaderBuggy(r io.Reader) error {
	var h [8]byte
	n, err := r.Read(h[:8])
	if err != nil {
		return err
	}
	if n < 8 {
		return ErrShort
	}
	return nil
}

func ReadHeaderFixed(r io.Reader) error {
	var h [8]byte
	_, err := io.ReadFull(r, h[:])
	return err
}
