//go:build goexperiment.jsonv2

package main

import (
	jsonv1 "encoding/json"
	"encoding/json/v2"
	"testing"
)

func TestSameOutput(t *testing.T) {
	a, _ := jsonv1.Marshal(&sample)
	b, _ := json.Marshal(&sample)
	t.Logf("v1 %d bytes, v2 %d bytes, equal %v", len(a), len(b), string(a) == string(b))
	t.Logf("%s", b)
}
