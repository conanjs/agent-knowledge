//go:build goexperiment.jsonv2

// encoding/json/v2 on the same order (GB-P15). Not built with GOEXPERIMENT=nojsonv2.
package synclab

import (
	"bytes"
	jsonv1 "encoding/json"
	"encoding/json/v2"
	"testing"
)

// TestV2SameBytes checks that v1 and v2 produce the same document for this order.
func TestV2SameBytes(t *testing.T) {
	v2, err := json.Marshal(order)
	if err != nil {
		t.Fatal(err)
	}
	v1, _ := jsonv1.Marshal(order)
	if !bytes.Equal(v1, v2) {
		t.Fatalf("v1 and v2 differ:\n%s\n%s", v1, v2)
	}
}

func BenchmarkJSONv2(b *testing.B) {
	b.Run("Marshal", func(b *testing.B) {
		b.ReportAllocs()
		for b.Loop() {
			if _, err := json.Marshal(order); err != nil {
				b.Fatal(err)
			}
		}
	})
	b.Run("Unmarshal", func(b *testing.B) {
		b.ReportAllocs()
		for b.Loop() {
			var o Order
			if err := json.Unmarshal(orderJSON, &o); err != nil {
				b.Fatal(err)
			}
		}
	})
}
