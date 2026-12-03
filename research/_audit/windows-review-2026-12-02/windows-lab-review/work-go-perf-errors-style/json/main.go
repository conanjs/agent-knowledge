package main

import (
	"encoding/json"
	jsonv2 "encoding/json/v2"
	"encoding/json/jsontext"
	"fmt"
	"io"
	"os"
	"runtime"
	"strings"
	"testing"
)

type Item struct {
	ID    int      `json:"id"`
	Name  string   `json:"name"`
	Price float64  `json:"price"`
	Tags  []string `json:"tags"`
	Note  string   `json:"note"`
}

func gen(path string) {
	f, _ := os.Create(path)
	defer f.Close()
	f.WriteString("[")
	for i := 0; i < 200000; i++ {
		if i > 0 {
			f.WriteString(",")
		}
		b, _ := json.Marshal(Item{ID: i, Name: fmt.Sprintf("item-%06d", i), Price: float64(i) / 7, Tags: []string{"a", "bb"}, Note: "some note text"})
		f.Write(b)
	}
	f.WriteString("]")
}

func hwm() string {
	b, _ := os.ReadFile("/proc/self/status")
	for _, l := range strings.Split(string(b), "\n") {
		if strings.HasPrefix(l, "VmHWM") {
			return strings.TrimSpace(strings.TrimPrefix(l, "VmHWM:"))
		}
	}
	return "?"
}

type Order struct {
	ID       string      `json:"id"`
	Customer string      `json:"customer"`
	Currency string      `json:"currency"`
	Items    []OrderItem `json:"items"`
	Total    float64     `json:"total"`
	Paid     bool        `json:"paid"`
}
type OrderItem struct {
	SKU   string  `json:"sku"`
	Name  string  `json:"name"`
	Qty   int     `json:"qty"`
	Price float64 `json:"price"`
}

func main() {
	mode := os.Args[1]
	path := "/tmp/items.json"
	var sum int
	var ms runtime.MemStats
	switch mode {
	case "gen":
		gen(path)
		st, _ := os.Stat(path)
		fmt.Println("size", st.Size())
		return
	case "readall":
		f, _ := os.Open(path)
		b, _ := io.ReadAll(f)
		var items []Item
		if err := json.Unmarshal(b, &items); err != nil {
			panic(err)
		}
		for _, it := range items {
			sum += it.ID
		}
	case "decodeall":
		f, _ := os.Open(path)
		var items []Item
		if err := json.NewDecoder(f).Decode(&items); err != nil {
			panic(err)
		}
		for _, it := range items {
			sum += it.ID
		}
	case "stream":
		f, _ := os.Open(path)
		dec := json.NewDecoder(f)
		if _, err := dec.Token(); err != nil {
			panic(err)
		}
		for dec.More() {
			var it Item
			if err := dec.Decode(&it); err != nil {
				panic(err)
			}
			sum += it.ID
		}
		if _, err := dec.Token(); err != nil {
			panic(err)
		}
	case "streamv2":
		f, _ := os.Open(path)
		dec := jsontext.NewDecoder(f)
		if _, err := dec.ReadToken(); err != nil {
			panic(err)
		}
		for dec.PeekKind() != ']' {
			var it Item
			if err := jsonv2.UnmarshalDecode(dec, &it); err != nil {
				panic(err)
			}
			sum += it.ID
		}
	case "order":
		o := Order{ID: "ord-000123", Customer: "customer-42", Currency: "EUR", Total: 123.45, Paid: true}
		for i := 0; i < 4; i++ {
			o.Items = append(o.Items, OrderItem{SKU: fmt.Sprintf("SKU-%04d", i), Name: "Widget number " + fmt.Sprint(i), Qty: i + 1, Price: 9.99 * float64(i+1)})
		}
		b, _ := json.Marshal(o)
		fmt.Println("order bytes", len(b))
		ma := testing.AllocsPerRun(1000, func() { json.Marshal(o) })
		ua := testing.AllocsPerRun(1000, func() { var x Order; json.Unmarshal(b, &x) })
		fmt.Println("v1 API: Marshal allocs", ma, "Unmarshal allocs", ua)
		return
	}
	runtime.ReadMemStats(&ms)
	fmt.Printf("%s sum=%d peakRSS=%s totalAlloc=%.0fMiB numGC=%d\n", mode, sum, hwm(), float64(ms.TotalAlloc)/(1<<20), ms.NumGC)
}
