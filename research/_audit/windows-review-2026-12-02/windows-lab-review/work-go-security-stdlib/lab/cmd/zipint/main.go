package main

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
)

func main() {
	fmt.Println("GODEBUG=", os.Getenv("GODEBUG"))
	names := []string{"ok.txt", "../escape.txt", "/abs.txt", "a/../../up.txt"}
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, n := range names {
		w, _ := zw.Create(n)
		w.Write([]byte("x"))
	}
	zw.Close()
	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	fmt.Printf("zip.NewReader err=%v ErrInsecurePath=%v reader!=nil=%v\n", err, errors.Is(err, zip.ErrInsecurePath), zr != nil)

	var tbuf bytes.Buffer
	tw := tar.NewWriter(&tbuf)
	for _, n := range names {
		tw.WriteHeader(&tar.Header{Name: n, Mode: 0o644, Size: 1})
		tw.Write([]byte("x"))
	}
	tw.Close()
	tr := tar.NewReader(&tbuf)
	for {
		h, err := tr.Next()
		if h == nil && err != nil {
			fmt.Println("tar end:", err)
			break
		}
		fmt.Printf("tar Next %q err=%v\n", h.Name, err)
	}

	dest, _ := os.MkdirTemp("", "out")
	root, err := os.OpenRoot(dest)
	if err != nil {
		panic(err)
	}
	for _, n := range names {
		j := filepath.Join("/tmp/out", n)
		_, cerr := root.Create(n)
		fmt.Printf("%-16q IsLocal=%-5v Join=%-18s root.Create err=%v\n", n, filepath.IsLocal(n), j, cerr)
	}
	_, err = root.Create("sub/file.txt")
	fmt.Println("root.Create(sub/file.txt) without MkdirAll:", err)

	fmt.Println("== GB-X10")
	n, err := strconv.Atoi("3000000000")
	fmt.Println("Atoi", n, err, "int32", int32(n))
	v, err := strconv.ParseInt("3000000000", 10, 32)
	fmt.Println("ParseInt 32", v, err)
	n2, _ := strconv.Atoi("-2147483649")
	fmt.Println("int32(-2147483649)", int32(n2))
}
