//go:build goexperiment.jsonv2

package main

import (
	jsonv1 "encoding/json"
	"encoding/json/v2"
	"testing"
)

func BenchmarkMarshalV2(b *testing.B) {
	for b.Loop() {
		out, err := json.Marshal(&sample)
		if err != nil {
			b.Fatal(err)
		}
		sinkB = out
	}
}

func BenchmarkUnmarshalV2(b *testing.B) {
	data, _ := jsonv1.Marshal(&sample)
	for b.Loop() {
		var o Order
		if err := json.Unmarshal(data, &o); err != nil {
			b.Fatal(err)
		}
		sinkO = o
	}
}
