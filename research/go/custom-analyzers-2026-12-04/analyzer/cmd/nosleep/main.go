// Command nosleep runs the nosleep analyzer standalone, or as go vet -vettool.
package main

import (
	"example.com/nosleep/nosleep"
	"golang.org/x/tools/go/analysis/singlechecker"
)

func main() { singlechecker.Main(nosleep.Analyzer) }
