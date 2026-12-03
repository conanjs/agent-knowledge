// Archive entries with unsafe names: what archive/zip does by default in Go 1.27.4,
// with GODEBUG=zipinsecurepath=0, and what filepath.IsLocal and os.Root do with them.
package main

import (
	"archive/zip"
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

func main() {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, name := range []string{"ok.txt", "../escape.txt", "/abs.txt", "a/../../up.txt"} {
		w, _ := zw.Create(name)
		w.Write([]byte("x"))
	}
	zw.Close()

	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	fmt.Printf("GODEBUG=%q zip.NewReader err=%v (ErrInsecurePath: %v)\n", os.Getenv("GODEBUG"), err, errors.Is(err, zip.ErrInsecurePath))
	if zr == nil {
		return
	}
	dest := "/tmp/out"
	os.MkdirAll(dest, 0o755)
	root, _ := os.OpenRoot(dest)
	defer root.Close()
	for _, f := range zr.File {
		naive := filepath.Join(dest, f.Name)
		_, rerr := root.Create(f.Name)
		fmt.Printf("%-16q IsLocal=%-5v filepath.Join -> %-18s os.Root.Create err=%v\n", f.Name, filepath.IsLocal(f.Name), naive, rerr)
	}
}
