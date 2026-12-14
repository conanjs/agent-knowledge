// Command mkproxy adds one module version to a file-based GOPROXY directory,
// in the layout of the GOPROXY protocol: <module>/@v/list, <version>.info,
// <version>.mod and <version>.zip. It uses only the standard library.
//
// Usage: mkproxy PROXY-DIR MODULE-PATH VERSION SOURCE-DIR RFC3339-TIME
package main

import (
	"archive/zip"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"unicode"
)

func main() {
	if len(os.Args) != 6 {
		fmt.Fprintln(os.Stderr, "usage: mkproxy PROXY-DIR MODULE-PATH VERSION SOURCE-DIR RFC3339-TIME")
		os.Exit(2)
	}
	proxy, mod, ver, src, when := os.Args[1], os.Args[2], os.Args[3], os.Args[4], os.Args[5]
	dir := filepath.Join(proxy, filepath.FromSlash(escape(mod)), "@v")
	check(os.MkdirAll(dir, 0o755))

	info, err := json.Marshal(map[string]string{"Version": ver, "Time": when})
	check(err)
	check(os.WriteFile(filepath.Join(dir, ver+".info"), info, 0o644))

	gomod, err := os.ReadFile(filepath.Join(src, "go.mod"))
	check(err)
	check(os.WriteFile(filepath.Join(dir, ver+".mod"), gomod, 0o644))

	zf, err := os.Create(filepath.Join(dir, ver+".zip"))
	check(err)
	zw := zip.NewWriter(zf)
	prefix := mod + "@" + ver + "/" // every file sits under module@version/
	check(filepath.WalkDir(src, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		rel, err := filepath.Rel(src, p)
		if err != nil {
			return err
		}
		w, err := zw.Create(prefix + filepath.ToSlash(rel))
		if err != nil {
			return err
		}
		b, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		_, err = w.Write(b)
		return err
	}))
	check(zw.Close())
	check(zf.Close())

	list, err := os.OpenFile(filepath.Join(dir, "list"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	check(err)
	fmt.Fprintln(list, ver)
	check(list.Close())
}

// escape applies the module proxy's case encoding: an upper-case letter
// becomes "!" followed by the lower-case letter.
func escape(path string) string {
	var b strings.Builder
	for _, r := range path {
		if unicode.IsUpper(r) {
			b.WriteByte('!')
			r = unicode.ToLower(r)
		}
		b.WriteRune(r)
	}
	return b.String()
}

func check(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, "mkproxy:", err)
		os.Exit(1)
	}
}
