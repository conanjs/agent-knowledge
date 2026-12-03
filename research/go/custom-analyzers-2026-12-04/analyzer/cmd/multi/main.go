// Command multi runs nosleep together with the nilness analyzer.
package main

import (
	"example.com/nosleep/nosleep"
	"golang.org/x/tools/go/analysis/multichecker"
	"golang.org/x/tools/go/analysis/passes/nilness"
)

func main() { multichecker.Main(nosleep.Analyzer, nilness.Analyzer) }
