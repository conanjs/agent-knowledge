package deq

import (
	"encoding/json"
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

type withSecret struct {
	Name   string
	secret string
}

func TestDeepEqualVsCmp(t *testing.T) {
	var nilItems Order
	emptyItems := Order{Items: []string{}}
	t.Logf("nil vs empty slice: DeepEqual=%v cmp.Equal=%v cmpopts.EquateEmpty=%v",
		reflect.DeepEqual(nilItems, emptyItems), cmp.Equal(nilItems, emptyItems),
		cmp.Equal(nilItems, emptyItems, cmpopts.EquateEmpty()))

	now := time.Now()
	b, _ := json.Marshal(Order{ID: 1, At: now})
	var back Order
	json.Unmarshal(b, &back)
	orig := Order{ID: 1, At: now}
	t.Logf("time after JSON round trip: DeepEqual=%v cmp.Equal=%v now.Equal(back.At)=%v",
		reflect.DeepEqual(orig, back), cmp.Equal(orig, back), now.Equal(back.At))

	want := Order{ID: 7, Items: []string{"book", "pen"}}
	got := Order{ID: 7, Items: []string{"book", "pencil"}}
	t.Logf("DeepEqual on a difference: %v (no detail)", reflect.DeepEqual(want, got))
	t.Logf("cmp.Diff(want, got):\n%s", cmp.Diff(want, got))

	func() {
		defer func() { t.Logf("cmp.Equal on unexported fields: panic=%v", recover() != nil) }()
		cmp.Equal(withSecret{"a", "x"}, withSecret{"a", "y"})
	}()
	t.Logf("with cmp.AllowUnexported: Equal=%v; DeepEqual=%v",
		cmp.Equal(withSecret{"a", "x"}, withSecret{"a", "y"}, cmp.AllowUnexported(withSecret{})),
		reflect.DeepEqual(withSecret{"a", "x"}, withSecret{"a", "y"}))
}
