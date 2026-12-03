// Package nosleep defines an analyzer that reports time.Sleep in non-test
// code, and, through a fact, calls to functions in other packages that
// themselves call time.Sleep.
package nosleep

import (
	"go/ast"
	"go/types"
	"strings"

	"golang.org/x/tools/go/analysis"
	"golang.org/x/tools/go/analysis/passes/inspect"
	"golang.org/x/tools/go/ast/inspector"
	"golang.org/x/tools/go/types/typeutil"
)

// Analyzer is the nosleep analyzer.
var Analyzer = &analysis.Analyzer{
	Name:      "nosleep",
	Doc:       "report time.Sleep in non-test code, and calls to functions of other packages that sleep",
	URL:       "https://example.com/nosleep",
	Requires:  []*analysis.Analyzer{inspect.Analyzer},
	FactTypes: []analysis.Fact{new(sleeps)},
	Run:       run,
}

// sleeps is an object fact: the function calls time.Sleep directly.
type sleeps struct{}

func (*sleeps) AFact()         {}
func (*sleeps) String() string { return "sleeps" }

func run(pass *analysis.Pass) (any, error) {
	ins := pass.ResultOf[inspect.Analyzer].(*inspector.Inspector)
	ins.Preorder([]ast.Node{(*ast.FuncDecl)(nil)}, func(n ast.Node) {
		fd := n.(*ast.FuncDecl)
		if fd.Body == nil || strings.HasSuffix(pass.Fset.File(fd.Pos()).Name(), "_test.go") {
			return
		}
		fn, _ := pass.TypesInfo.Defs[fd.Name].(*types.Func)
		ast.Inspect(fd.Body, func(n ast.Node) bool {
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			callee := typeutil.StaticCallee(pass.TypesInfo, call)
			if callee == nil {
				return true
			}
			if callee.Pkg() != nil && callee.Pkg().Path() == "time" && callee.Name() == "Sleep" {
				pass.Reportf(call.Pos(), "time.Sleep in non-test code")
				if fn != nil {
					pass.ExportObjectFact(fn, new(sleeps))
				}
				return true
			}
			if callee.Pkg() != pass.Pkg && pass.ImportObjectFact(callee, new(sleeps)) {
				pass.Reportf(call.Pos(), "call to %s.%s, which calls time.Sleep", callee.Pkg().Name(), callee.Name())
			}
			return true
		})
	})
	return nil, nil
}
