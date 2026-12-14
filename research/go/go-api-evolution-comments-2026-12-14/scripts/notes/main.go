// Command notes prints the notes that go/doc collects from the non-test Go
// files of one package directory: comments of the form MARKER(uid): body.
//
// Usage: notes DIR IMPORT-PATH
package main

import (
	"fmt"
	"go/ast"
	"go/doc"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

func main() {
	dir, importPath := os.Args[1], os.Args[2]
	entries, err := os.ReadDir(dir)
	check(err)
	fset := token.NewFileSet()
	var files []*ast.File
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		f, err := parser.ParseFile(fset, filepath.Join(dir, name), nil, parser.ParseComments)
		check(err)
		files = append(files, f)
	}
	p, err := doc.NewFromFiles(fset, files, importPath)
	check(err)
	markers := make([]string, 0, len(p.Notes))
	for m := range p.Notes {
		markers = append(markers, m)
	}
	slices.Sort(markers)
	for _, m := range markers {
		for _, n := range p.Notes[m] {
			pos := fset.Position(n.Pos)
			fmt.Printf("%s uid=%q %s:%d body=%q\n", m, n.UID, filepath.Base(pos.Filename), pos.Line, strings.TrimSpace(n.Body))
		}
	}
	fmt.Printf("Bugs (deprecated field): %d\n", len(p.Bugs))
}

func check(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, "notes:", err)
		os.Exit(1)
	}
}
