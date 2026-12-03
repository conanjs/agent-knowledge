package main

import (
	"encoding/json"
	"fmt"
	"reflect"
	"time"
	_ "time/tzdata"
)

type Order struct{ At time.Time }

func main() {
	a := Order{At: time.Now()}
	b, _ := json.Marshal(a)
	var c Order
	_ = json.Unmarshal(b, &c)
	fmt.Printf("json=%s loc before=%v after=%v\n", b, a.At.Location(), c.At.Location())
	fmt.Println("DeepEqual", reflect.DeepEqual(a, c), "time.Equal", a.At.Equal(c.At))
	fmt.Println("Round(0)", reflect.DeepEqual(Order{a.At.Round(0)}, c))
	fmt.Println("Round(0).UTC()", reflect.DeepEqual(Order{a.At.Round(0).UTC()}, c))
}
