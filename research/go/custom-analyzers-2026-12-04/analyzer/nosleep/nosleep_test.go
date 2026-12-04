package nosleep_test

import (
	"testing"

	"example.com/nosleep/nosleep"
	"golang.org/x/tools/go/analysis/analysistest"
)

func TestNoSleep(t *testing.T) {
	analysistest.Run(t, analysistest.TestData(), nosleep.Analyzer, "a", "b")
}
