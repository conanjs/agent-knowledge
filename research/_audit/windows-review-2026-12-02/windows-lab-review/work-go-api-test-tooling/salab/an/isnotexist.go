// Package isnotexist reports os.IsNotExist calls and suggests errors.Is(err, fs.ErrNotExist).
package isnotexist

import (
	"fmt"
	"go/ast"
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

func hasImport(f *ast.File, path string) bool {
	for _, s := range f.Imports {
		if p, _ := strconv.Unquote(s.Path.Value); p == path {
			return true
		}
	}
	return false
}

func run(pass *analysis.Pass) (any, error) {
	insp := pass.ResultOf[inspect.Analyzer].(*inspector.Inspector)
	insp.Preorder([]ast.Node{(*ast.CallExpr)(nil)}, func(n ast.Node) {
		call := n.(*ast.CallExpr)
		fn := typeutil.StaticCallee(pass.TypesInfo, call)
		if fn == nil || fn.Pkg() == nil || fn.Pkg().Path() != "os" || fn.Name() != "IsNotExist" || len(call.Args) != 1 {
			return
		}
		var file *ast.File
		for _, f := range pass.Files {
			if f.FileStart <= call.Pos() && call.Pos() < f.FileEnd {
				file = f
			}
		}
		arg := pass.Fset.File(call.Pos())
		_ = arg
		argText := string(readSrc(pass, call.Args[0]))
		edits := []analysis.TextEdit{{
			Pos:     call.Pos(),
			End:     call.End(),
			NewText: []byte(fmt.Sprintf("errors.Is(%s, fs.ErrNotExist)", argText)),
		}}
		var add string
		if file != nil && !hasImport(file, "errors") {
			add += "\t\"errors\"\n"
		}
		if file != nil && !hasImport(file, "io/fs") {
			add += "\t\"io/fs\"\n"
		}
		if add != "" && file != nil && len(file.Imports) > 0 {
			// insert after the opening of the first import decl's first spec line
			first := file.Imports[0]
			edits = append(edits, analysis.TextEdit{Pos: first.Pos(), End: first.Pos(), NewText: []byte(add[1:] + "\t")})
		}
		pass.Report(analysis.Diagnostic{
			Pos:     call.Pos(),
			End:     call.End(),
			Message: "os.IsNotExist does not unwrap errors; use errors.Is(err, fs.ErrNotExist)",
			SuggestedFixes: []analysis.SuggestedFix{{
				Message:   "use errors.Is(err, fs.ErrNotExist)",
				TextEdits: edits,
			}},
		})
	})
	return nil, nil
}

func readSrc(pass *analysis.Pass, e ast.Expr) []byte {
	tf := pass.Fset.File(e.Pos())
	content, err := pass.ReadFile(tf.Name())
	if err != nil {
		return []byte("err")
	}
	return content[tf.Offset(e.Pos()):tf.Offset(e.End())]
}
