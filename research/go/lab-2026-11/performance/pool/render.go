package main

import (
	"bytes"
	"io"
	"strconv"
	"sync"
)

const lines = 1000 // about 16 KiB of output per call

// fill writes about 16 KiB without allocating: numbers go straight into the buffer.
func fill(b *bytes.Buffer, id int) {
	for i := range lines {
		b.WriteString("request ")
		b.Write(strconv.AppendInt(b.AvailableBuffer(), int64(id), 10))
		b.WriteString(" line ")
		b.Write(strconv.AppendInt(b.AvailableBuffer(), int64(i), 10))
		b.WriteByte('\n')
	}
}

// 1. A new buffer per call.
func renderNew(w io.Writer, id int) {
	var b bytes.Buffer
	b.Grow(16 << 10)
	fill(&b, id)
	w.Write(b.Bytes())
}

// 2. Pool of *bytes.Buffer, reset before use.
var bufPool = sync.Pool{New: func() any { return new(bytes.Buffer) }}

func renderPool(w io.Writer, id int) {
	b := bufPool.Get().(*bytes.Buffer)
	b.Reset()
	fill(b, id)
	w.Write(b.Bytes())
	bufPool.Put(b)
}

// 3. Pool of []byte values (staticcheck SA6002).
var slicePool = sync.Pool{New: func() any { return make([]byte, 0, 16<<10) }}

func renderSlicePool(w io.Writer, id int) {
	buf := slicePool.Get().([]byte)[:0]
	b := bytes.NewBuffer(buf)
	fill(b, id)
	w.Write(b.Bytes())
	slicePool.Put(b.Bytes()[:0]) // the slice header is copied into an interface: one allocation
}

// 4. Pool of *[]byte.
var ptrPool = sync.Pool{New: func() any { s := make([]byte, 0, 16<<10); return &s }}

func renderPtrPool(w io.Writer, id int) {
	p := ptrPool.Get().(*[]byte)
	b := bytes.NewBuffer((*p)[:0])
	fill(b, id)
	w.Write(b.Bytes())
	*p = b.Bytes()[:0]
	ptrPool.Put(p)
}
