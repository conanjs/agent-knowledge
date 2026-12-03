package main

import (
	"bufio"
	"bytes"
	jsonv1 "encoding/json"
	"encoding/json/jsontext"
	jsonv2 "encoding/json/v2"
	"fmt"
	"io"
	"os"
	"runtime"
	"strings"
)

type Item struct {
	SKU   string  `json:"sku"`
	Qty   int     `json:"qty"`
	Price float64 `json:"price"`
	Note  string  `json:"note"`
}

const n = 200_000

func gen(path string) {
	f, _ := os.Create(path)
	w := bufio.NewWriter(f)
	w.WriteString("[")
	for i := range n {
		if i > 0 {
			w.WriteString(",")
		}
		fmt.Fprintf(w, `{"sku":"SKU-%07d","qty":%d,"price":%d.99,"note":"%s"}`, i, i%7, i%100, strings.Repeat("x", 40))
	}
	w.WriteString("]")
	w.Flush()
	f.Close()
}

func peakRSS() string {
	b, _ := os.ReadFile("/proc/self/status")
	for _, l := range strings.Split(string(b), "\n") {
		if strings.HasPrefix(l, "VmHWM:") {
			return strings.TrimSpace(strings.TrimPrefix(l, "VmHWM:"))
		}
	}
	return "?"
}

func main() {
	mode := os.Args[1]
	path := "data.json"
	if mode == "gen" {
		gen(path)
		st, _ := os.Stat(path)
		fmt.Printf("generated %s: %d items, %d bytes\n", path, n, st.Size())
		return
	}
	f, err := os.Open(path)
	if err != nil {
		panic(err)
	}
	defer f.Close()
	total := 0
	switch mode {
	case "readall-unmarshal":
		data, _ := io.ReadAll(f)
		var items []Item
		if err := jsonv1.Unmarshal(data, &items); err != nil {
			panic(err)
		}
		for _, it := range items {
			total += it.Qty
		}
	case "decoder-whole":
		var items []Item
		if err := jsonv1.NewDecoder(f).Decode(&items); err != nil {
			panic(err)
		}
		for _, it := range items {
			total += it.Qty
		}
	case "decoder-stream":
		dec := jsonv1.NewDecoder(f)
		if _, err := dec.Token(); err != nil { // [
			panic(err)
		}
		for dec.More() {
			var it Item
			if err := dec.Decode(&it); err != nil {
				panic(err)
			}
			total += it.Qty
		}
		if _, err := dec.Token(); err != nil { // ]
			panic(err)
		}
	case "v2-stream":
		dec := jsontext.NewDecoder(f)
		if _, err := dec.ReadToken(); err != nil { // [
			panic(err)
		}
		for dec.PeekKind() != ']' {
			var it Item
			if err := jsonv2.UnmarshalDecode(dec, &it); err != nil {
				panic(err)
			}
			total += it.Qty
		}
	default:
		panic("unknown mode")
	}
	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)
	fmt.Printf("%-18s sum(qty)=%d  peak RSS %s  allocated %4d MiB  GC cycles %d\n", mode, total, peakRSS(), ms.TotalAlloc>>20, ms.NumGC)
	_ = bytes.MinRead
}
