package iotestlab

import (
	"errors"
	"io"
)

var ErrShort = errors.New("short header")

// HeaderBuggy assumes one Read fills the buffer.
func HeaderBuggy(r io.Reader) ([8]byte, error) {
	var h [8]byte
	n, err := r.Read(h[:])
	if n < len(h) {
		return h, ErrShort
	}
	return h, err
}

// HeaderFixed reads until the buffer is full.
func HeaderFixed(r io.Reader) ([8]byte, error) {
	var h [8]byte
	_, err := io.ReadFull(r, h[:])
	return h, err
}
