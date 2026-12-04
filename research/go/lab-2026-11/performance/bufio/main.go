package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"runtime"
	"strconv"
	"strings"
)

type countingWriter struct {
	w     io.Writer
	calls int
	bytes int
}

func (c *countingWriter) Write(p []byte) (int, error) {
	c.calls++
	c.bytes += len(p)
	return c.w.Write(p)
}

type countingReader struct {
	r     io.Reader
	calls int
}

func (c *countingReader) Read(p []byte) (int, error) {
	c.calls++
	return c.r.Read(p)
}

func writeLines(w io.Writer, n int) {
	for i := range n {
		io.WriteString(w, "line ")
		io.WriteString(w, strconv.Itoa(i))
		io.WriteString(w, "\n")
	}
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH)
	const n = 10_000
	devnull, _ := os.OpenFile(os.DevNull, os.O_WRONLY, 0)

	direct := &countingWriter{w: devnull}
	writeLines(direct, n)
	fmt.Printf("unbuffered:          %6d Write calls for %d bytes\n", direct.calls, direct.bytes)

	under := &countingWriter{w: devnull}
	bw := bufio.NewWriter(under) // default size
	writeLines(bw, n)
	fmt.Printf("bufio.NewWriter:     %6d Write calls before Flush, buffered %d bytes\n", under.calls, bw.Buffered())
	if err := bw.Flush(); err != nil {
		panic(err)
	}
	fmt.Printf("bufio.NewWriter:     %6d Write calls after Flush for %d bytes (buffer %d bytes)\n", under.calls, under.bytes, bw.Size())

	under64 := &countingWriter{w: devnull}
	bw64 := bufio.NewWriterSize(under64, 64<<10)
	writeLines(bw64, n)
	bw64.Flush()
	fmt.Printf("bufio.NewWriterSize 64 KiB: %d Write calls for %d bytes\n", under64.calls, under64.bytes)

	text := strings.Repeat("0123456789abcdef", 6250) // 100,000 bytes
	cr := &countingReader{r: strings.NewReader(text)}
	one := make([]byte, 1)
	for {
		if _, err := cr.Read(one); err != nil {
			break
		}
	}
	fmt.Printf("byte-by-byte Read:   %6d Read calls for %d bytes\n", cr.calls, len(text))

	cr2 := &countingReader{r: strings.NewReader(text)}
	br := bufio.NewReader(cr2)
	count := 0
	for {
		if _, err := br.ReadByte(); err != nil {
			break
		}
		count++
	}
	fmt.Printf("bufio.Reader.ReadByte: %4d Read calls for %d bytes\n", cr2.calls, count)
}
