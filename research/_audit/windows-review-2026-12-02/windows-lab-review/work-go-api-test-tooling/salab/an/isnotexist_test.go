package isnotexist_test

import (
	"testing"

	"golang.org/x/tools/go/analysis/analysistest"

	"lab.example/isnotexist"
)

func Test(t *testing.T) {
	analysistest.Run(t, analysistest.TestData(), isnotexist.Analyzer, "a")
}
