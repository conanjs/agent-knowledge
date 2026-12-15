package orders_test

import (
	"bytes"
	"encoding/json"
	jsonv2 "encoding/json/v2"
	"fmt"
	"testing"

	"example.com/shop/internal/orders"
)

// TestJSONv1AndV2 prints how the two standard JSON packages of Go 1.27 treat
// the same inputs when they decode a request DTO.
func TestJSONv1AndV2(t *testing.T) {
	inputs := []struct{ name, in string }{
		{"exact field names", `{"sku":"pen","qty":2,"unit_cents":150}`},
		{"unknown field", `{"sku":"pen","qty":2,"unit_cents":150,"admin":true}`},
		{"field name in another case", `{"SKU":"pen","QTY":2,"Unit_Cents":150}`},
		{"the same field twice", `{"sku":"pen","qty":2,"qty":50,"unit_cents":150}`},
		{"data after the value", `{"sku":"pen","qty":2,"unit_cents":150} trailing`},
	}
	show := func(req orders.CreateRequest, err error) string {
		if err != nil {
			return "error: " + err.Error()
		}
		return fmt.Sprintf("ok %+v", req)
	}
	for _, c := range inputs {
		var a, b, d, e orders.CreateRequest
		errA := json.Unmarshal([]byte(c.in), &a)
		dec := json.NewDecoder(bytes.NewReader([]byte(c.in)))
		dec.DisallowUnknownFields()
		errB := dec.Decode(&b)
		errD := jsonv2.Unmarshal([]byte(c.in), &d)
		errE := jsonv2.Unmarshal([]byte(c.in), &e, jsonv2.RejectUnknownMembers(true))
		t.Logf("%s: %s", c.name, c.in)
		t.Logf("  encoding/json Unmarshal                          %s", show(a, errA))
		t.Logf("  encoding/json Decoder + DisallowUnknownFields    %s", show(b, errB))
		t.Logf("  encoding/json/v2 Unmarshal                       %s", show(d, errD))
		t.Logf("  encoding/json/v2 Unmarshal + RejectUnknownMembers %s", show(e, errE))
	}
}
