// Package isnotexist defines an analyzer that reports calls to os.IsNotExist.
//
// os.IsNotExist does not unwrap errors, so it returns false for an error
// wrapped with fmt.Errorf("...: %w", err). errors.Is(err, fs.ErrNotExist)
// follows the wrap chain. The analyzer suggests that rewrite as a fix.
package isnotexist

import (
	"bytes"
	"go/ast"
	"go/printer"
	"go/token"
	"strconv"

	"golang.org/x/tools/go/analysis"
	"golang.org/x/tools/go/analysis/passes/inspect"
	"golang.org/x/tools/go/ast/inspector"
	"golang.org/x/tools/go/types/typeutil"
)

var Analyzer = &analysis.Analyzer{
	Name:     "isnotexist",
	Doc:      "report os.IsNotExist calls, which miss wrapped errors; suggest errors.Is(err, fs.ErrNotExist)",
	Requires: []*analysis.Analyzer{inspect.Analyzer},
	Run:      run,
}

func run(pass *analysis.Pass) (any, error) {
	ins := pass.ResultOf[inspect.Analyzer].(*inspector.Inspector)
	ins.Preorder([]ast.Node{(*ast.CallExpr)(nil)}, func(n ast.Node) {
		call := n.(*ast.CallExpr)
		// Type information, not the spelling "os.", decides what is called.
		fn := typeutil.StaticCallee(pass.TypesInfo, call)
		if fn == nil || fn.Pkg() == nil || fn.Pkg().Path() != "os" || fn.Name() != "IsNotExist" || len(call.Args) != 1 {
			return
		}
		var arg bytes.Buffer
		if err := printer.Fprint(&arg, pass.Fset, call.Args[0]); err != nil {
			return
		}
		edits := []analysis.TextEdit{{
			Pos:     call.Pos(),
			End:     call.End(),
			NewText: []byte("errors.Is(" + arg.String() + ", fs.ErrNotExist)"),
		}}
		if f := fileOf(pass, call.Pos()); f != nil {
			edits = append(edits, importEdits(f, "errors", "io/fs")...)
		}
		pass.Report(analysis.Diagnostic{
			Pos:     call.Pos(),
			End:     call.End(),
			Message: "os.IsNotExist does not unwrap errors; use errors.Is(err, fs.ErrNotExist)",
			SuggestedFixes: []analysis.SuggestedFix{{
				Message:   "Replace with errors.Is(err, fs.ErrNotExist)",
				TextEdits: edits,
			}},
		})
	})
	return nil, nil
}

func fileOf(pass *analysis.Pass, pos token.Pos) *ast.File {
	for _, f := range pass.Files {
		if f.FileStart <= pos && pos < f.FileEnd {
			return f
		}
	}
	return nil
}

// importEdits adds the missing import paths to the file's first import
// declaration; gofmt sorts them afterwards.
func importEdits(f *ast.File, paths ...string) []analysis.TextEdit {
	have := map[string]bool{}
	for _, spec := range f.Imports {
		if p, err := strconv.Unquote(spec.Path.Value); err == nil {
			have[p] = true
		}
	}
	var text string
	for _, p := range paths {
		if !have[p] {
			text += "\n\t" + strconv.Quote(p)
		}
	}
	if text == "" {
		return nil
	}
	for _, decl := range f.Decls {
		gd, ok := decl.(*ast.GenDecl)
		if !ok || gd.Tok != token.IMPORT {
			continue
		}
		if gd.Lparen.IsValid() {
			return []analysis.TextEdit{{Pos: gd.Lparen + 1, End: gd.Lparen + 1, NewText: []byte(text)}}
		}
		return []analysis.TextEdit{{Pos: gd.End(), End: gd.End(), NewText: []byte("\nimport (" + text + "\n)")}}
	}
	return nil
}
