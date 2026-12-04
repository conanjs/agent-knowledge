package main

import (
	"fmt"
	"reflect"

	"lab.example/apilab/emb"
)

func names(t reflect.Type) []string {
	var out []string
	for i := 0; i < t.NumMethod(); i++ {
		out = append(out, t.Method(i).Name)
	}
	return out
}

func main() {
	fmt.Println("*emb.Cache", names(reflect.TypeFor[*emb.Cache]()))
	fmt.Println("*emb.SafeCache", names(reflect.TypeFor[*emb.SafeCache]()))
	fmt.Println("emb.Cache (value)", names(reflect.TypeFor[emb.Cache]()))
}
