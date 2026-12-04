package cmpx

import (
	"encoding/json"
	"math"
	"reflect"
	"testing"
	"time"

	"github.com/google/go-cmp/cmp"
	"github.com/google/go-cmp/cmp/cmpopts"
)

type Order struct {
	ID    int
	Items []string
	At    time.Time
}

type secret struct{ a, b int }

func TestCmp(t *testing.T) {
	var nilS []string
	empty := []string{}
	t.Logf("nil vs empty: DeepEqual=%v cmp.Equal=%v EquateEmpty=%v", reflect.DeepEqual(nilS, empty), cmp.Equal(nilS, empty), cmp.Equal(nilS, empty, cmpopts.EquateEmpty()))

	o := Order{ID: 1, Items: []string{"pen"}, At: time.Now()}
	b, _ := json.Marshal(o)
	var o2 Order
	_ = json.Unmarshal(b, &o2)
	t.Logf("json round trip: DeepEqual=%v cmp.Equal=%v time.Equal=%v", reflect.DeepEqual(o, o2), cmp.Equal(o, o2), o.At.Equal(o2.At))
	t.Logf("loc before=%v after=%v", o.At.Location(), o2.At.Location())
	// strip the monotonic reading only: is DeepEqual still false?
	o3 := o
	o3.At = o.At.Round(0)
	t.Logf("after Round(0) (no monotonic): DeepEqual(o3,o2)=%v", reflect.DeepEqual(o3, o2))
	o4 := o
	o4.At = o.At.Round(0).UTC()
	t.Logf("after Round(0).UTC(): DeepEqual(o4,o2)=%v", reflect.DeepEqual(o4, o2))

	got := Order{ID: 1, Items: []string{"pencil"}}
	want := Order{ID: 1, Items: []string{"pen"}}
	t.Logf("DeepEqual=%v\ncmp.Diff(want,got):\n%s", reflect.DeepEqual(want, got), cmp.Diff(want, got))

	func() {
		defer func() { t.Logf("cmp.Equal unexported: recovered=%v", recover() != nil) }()
		cmp.Equal(secret{1, 2}, secret{1, 2})
	}()
	t.Logf("AllowUnexported: %v", cmp.Equal(secret{1, 2}, secret{1, 3}, cmp.AllowUnexported(secret{})))

	// is DeepEqual "byte by byte"?
	type F struct{ V float64 }
	negZero := math.Copysign(0, -1)
	t.Logf("DeepEqual(+0,-0)=%v DeepEqual(NaN,NaN)=%v", reflect.DeepEqual(F{0}, F{negZero}), reflect.DeepEqual(F{math.NaN()}, F{math.NaN()}))
	x, y := 1, 1
	type P struct{ p *int }
	t.Logf("DeepEqual pointers to equal ints at different addresses=%v", reflect.DeepEqual(P{&x}, P{&y}))
}
