package main

import "fmt"

func main() {
	fmt.Println(sumByValue(recs), sumByIndex(recs), sumByPointer(recs), sumCallByValue(recs), sumCallByIndexValue(recs), sumCallByPointer(recs))
}
