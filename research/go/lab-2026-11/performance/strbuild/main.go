package main

import (
	"fmt"
	"runtime"
	"strconv"
	"testing"
)

var sinkS string
var sinkB []byte

func measure(name string, f func()) {
	const runs = 200
	allocs := testing.AllocsPerRun(runs, f)
	var a, b runtime.MemStats
	runtime.GC()
	runtime.ReadMemStats(&a)
	for range runs {
		f()
	}
	runtime.ReadMemStats(&b)
	fmt.Printf("%-44s allocs/call %5.0f  bytes/call %8d\n", name, allocs, (b.TotalAlloc-a.TotalAlloc)/runs)
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH)
	fmt.Println("1,000 pieces \"item-100\" to \"item-1099\", joined with commas:")
	results := map[string]bool{}
	measure("s += \",\" + p", func() { sinkS = concat(parts) })
	results[sinkS] = true
	measure("s = fmt.Sprintf(\"%s,%s\", s, p)", func() { sinkS = sprintfLoop(parts) })
	results[sinkS] = true
	measure("strings.Builder, no Grow", func() { sinkS = builder(parts) })
	results[sinkS] = true
	measure("fmt.Fprintf(&builder, \"%s\", p)", func() { sinkS = fprintfBuilder(parts) })
	results[sinkS] = true
	measure("strings.Builder with Grow(total)", func() { sinkS = builderGrow(parts) })
	results[sinkS] = true
	measure("bytes.Buffer with Grow(total), then String()", func() { sinkS = bufferGrow(parts) })
	results[sinkS] = true
	measure("strings.Join(parts, \",\")", func() { sinkS = join(parts) })
	results[sinkS] = true
	fmt.Println("distinct results:", len(results), "length:", len(sinkS))
	fmt.Println("1,000 six-digit integers, one line:")
	measure("fmt.Fprintf(&builder, \"%d,\", n)", func() { sinkS = numsFprintf(nums) })
	measure("builder.WriteString(strconv.Itoa(n))", func() { sinkS = numsItoa(nums) })
	buf := make([]byte, 0, 8192)
	measure("strconv.AppendInt(buf, n, 10), buf reused", func() { sinkB = numsAppendInt(buf, nums) })
	fmt.Println("one integer to a string:")
	for _, n := range []int{42, 200, 123456} {
		measure(fmt.Sprintf("fmt.Sprint(%d)", n), func() { sinkS = fmt.Sprint(n) })
		measure(fmt.Sprintf("fmt.Sprintf(\"%%d\", %d)", n), func() { sinkS = fmt.Sprintf("%d", n) })
		measure(fmt.Sprintf("strconv.Itoa(%d)", n), func() { sinkS = strconv.Itoa(n) })
	}
	b := make([]byte, 0, 32)
	measure("strconv.AppendInt(b[:0], 123456, 10)", func() { sinkB = strconv.AppendInt(b[:0], 123456, 10) })
}
