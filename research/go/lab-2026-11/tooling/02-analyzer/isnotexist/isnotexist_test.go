package isnotexist_test

import (
	"testing"

	"golang.org/x/tools/go/analysis/analysistest"

	"lab.example/isnotexist"
)

func TestAnalyzer(t *testing.T) {
	analysistest.RunWithSuggestedFixes(t, analysistest.TestData(), isnotexist.Analyzer, "a")
}
