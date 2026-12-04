package main

import (
	"encoding/json"
	"testing"
)

var sinkB []byte
var sinkO Order

func BenchmarkMarshalV1(b *testing.B) {
	for b.Loop() {
		out, err := json.Marshal(&sample)
		if err != nil {
			b.Fatal(err)
		}
		sinkB = out
	}
}

func BenchmarkUnmarshalV1(b *testing.B) {
	data, _ := json.Marshal(&sample)
	for b.Loop() {
		var o Order
		if err := json.Unmarshal(data, &o); err != nil {
			b.Fatal(err)
		}
		sinkO = o
	}
}
