// Command isnotexist runs the isnotexist analyzer.
// Run it on packages directly (isnotexist ./...) or through go vet
// (go vet -vettool=$(command -v isnotexist) ./...).
package main

import (
	"golang.org/x/tools/go/analysis/singlechecker"

	"lab.example/isnotexist"
)

func main() { singlechecker.Main(isnotexist.Analyzer) }
