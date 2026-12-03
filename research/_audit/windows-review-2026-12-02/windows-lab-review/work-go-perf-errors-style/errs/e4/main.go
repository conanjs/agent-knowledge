package main

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"strings"
	"testing/fstest"
)

type lineReader struct {
	r    io.Reader
	wrap bool
}

func (l *lineReader) Read(p []byte) (int, error) {
	n, err := l.r.Read(p)
	if err == io.EOF && l.wrap {
		return n, fmt.Errorf("lineReader: %w", io.EOF)
	}
	return n, err
}

func main() {
	for _, wrap := range []bool{true, false} {
		b, err := io.ReadAll(&lineReader{strings.NewReader("a\nb\n"), wrap})
		fmt.Printf("wrap=%v ReadAll data=%q err=%v is=%v\n", wrap, b, err, errors.Is(err, io.EOF))
		n, err := io.Copy(io.Discard, &lineReader{strings.NewReader("a\nb\n"), wrap})
		fmt.Printf("wrap=%v Copy n=%d err=%v\n", wrap, n, err)
		sc := bufio.NewScanner(&lineReader{strings.NewReader("a\nb\n"), wrap})
		lines := 0
		for sc.Scan() {
			lines++
		}
		fmt.Printf("wrap=%v Scanner lines=%d Err=%v\n", wrap, lines, sc.Err())
	}
	fsys := fstest.MapFS{
		"a.txt":         {Data: []byte("a")},
		"b-skip/x.txt":  {Data: []byte("x")},
		"c/y.txt":       {Data: []byte("y")},
		"d.txt":         {Data: []byte("d")},
	}
	for _, wrap := range []bool{true, false} {
		var seen []string
		err := fs.WalkDir(fsys, ".", func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			seen = append(seen, path)
			if d.IsDir() && path == "b-skip" {
				if wrap {
					return fmt.Errorf("skip %s: %w", path, fs.SkipDir)
				}
				return fs.SkipDir
			}
			return nil
		})
		fmt.Printf("wrap=%v walk err=%v seen=%v\n", wrap, err, seen)
	}
	_ = os.Stdout
}
