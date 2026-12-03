// e4-control-sentinels: some sentinel errors are compared with == by the standard library,
// so the code that returns them must not wrap them.
package main

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"strings"
	"testing/fstest"
)

// wrappedEOFReader returns its data, then a wrapped io.EOF: the mistake under test.
type wrappedEOFReader struct{ r io.Reader }

func (w wrappedEOFReader) Read(p []byte) (int, error) {
	n, err := w.r.Read(p)
	if err == io.EOF {
		return n, fmt.Errorf("lineReader: %w", err)
	}
	return n, err
}

func newWrapped() io.Reader { return wrappedEOFReader{strings.NewReader("a\nb\n")} }

func main() {
	data, err := io.ReadAll(strings.NewReader("a\nb\n"))
	fmt.Printf("io.ReadAll, plain io.EOF:   %q, err=%v\n", data, err)
	data, err = io.ReadAll(newWrapped())
	fmt.Printf("io.ReadAll, wrapped io.EOF: %q, err=%v (errors.Is(err, io.EOF)=%v)\n", data, err, errors.Is(err, io.EOF))
	n, err := io.Copy(io.Discard, newWrapped())
	fmt.Printf("io.Copy, wrapped io.EOF:    n=%d, err=%v\n", n, err)
	sc := bufio.NewScanner(newWrapped())
	lines := 0
	for sc.Scan() {
		lines++
	}
	fmt.Printf("bufio.Scanner, wrapped:     %d lines, Err()=%v\n", lines, sc.Err())

	fsys := fstest.MapFS{"a-keep/1.txt": {}, "b-skip/2.txt": {}, "c-keep/3.txt": {}}
	for _, wrap := range []bool{false, true} {
		var seen []string
		err := fs.WalkDir(fsys, ".", func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if d.IsDir() && path == "b-skip" {
				if wrap {
					return fmt.Errorf("skip %s: %w", path, fs.SkipDir)
				}
				return fs.SkipDir
			}
			if !d.IsDir() {
				seen = append(seen, path)
			}
			return nil
		})
		fmt.Printf("fs.WalkDir, SkipDir wrapped=%v: files=%v err=%v\n", wrap, seen, err)
	}
}
