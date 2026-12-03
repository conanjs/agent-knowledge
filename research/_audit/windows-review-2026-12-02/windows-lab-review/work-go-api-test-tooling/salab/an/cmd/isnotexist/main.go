package main

import (
	"golang.org/x/tools/go/analysis/singlechecker"

	"lab.example/isnotexist"
)

func main() { singlechecker.Main(isnotexist.Analyzer) }
