package main

import (
	"archive/zip"
	"bytes"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

func extract(zr *zip.Reader, dest string) error {
	root, err := os.OpenRoot(dest)
	if err != nil {
		return err
	}
	defer root.Close()
	for _, f := range zr.File {
		if !filepath.IsLocal(f.Name) {
			return fmt.Errorf("unsafe path %q", f.Name)
		}
		if err := root.MkdirAll(filepath.Dir(f.Name), 0o755); err != nil {
			return err
		}
		out, err := root.Create(f.Name)
		if err != nil {
			return err
		}
		rc, _ := f.Open()
		io.Copy(out, rc)
		rc.Close()
		out.Close()
	}
	return nil
}

func mk(names ...string) *zip.Reader {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, n := range names {
		w, _ := zw.Create(n)
		w.Write([]byte("x"))
	}
	zw.Close()
	zr, _ := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	return zr
}

func main() {
	d, _ := os.MkdirTemp("", "x")
	fmt.Println("nested:", extract(mk("ok.txt", "sub/dir/file.txt"), d))
	_, err := os.Stat(filepath.Join(d, "sub/dir/file.txt"))
	fmt.Println("nested file exists:", err == nil)
	d2, _ := os.MkdirTemp("", "y")
	fmt.Println("hostile:", extract(mk("ok.txt", "../escape.txt"), d2))
}