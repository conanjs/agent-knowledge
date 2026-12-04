// stdlab runs one small case per row of the containers, hashing and
// compression reference. Standard library only. No case is timed.
package main

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"container/heap"
	"container/list"
	"container/ring"
	"encoding/binary"
	"errors"
	"fmt"
	"hash/crc32"
	"hash/crc64"
	"hash/fnv"
	"hash/maphash"
	"io"
	"math/big"
	"math/bits"
	"os"
	"strings"
	"time"
)

func section(s string) { fmt.Printf("\n== %s\n", s) }

// IntHeap is the min-heap from the container/heap example.
type IntHeap []int

func (h IntHeap) Len() int           { return len(h) }
func (h IntHeap) Less(i, j int) bool { return h[i] < h[j] }
func (h IntHeap) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }
func (h *IntHeap) Push(x any)        { *h = append(*h, x.(int)) }
func (h *IntHeap) Pop() any {
	old := *h
	n := len(old)
	x := old[n-1]
	*h = old[:n-1]
	return x
}

func main() {
	section("container/heap")
	h := &IntHeap{5, 2, 8}
	heap.Init(h)
	heap.Push(h, 3)
	fmt.Println("min after Init+Push(3):", (*h)[0])
	(*h)[len(*h)-1] = 0 // change a priority in place
	heap.Fix(h, len(*h)-1)
	fmt.Println("min after setting last to 0 and Fix:", (*h)[0])
	fmt.Println("Remove(h, 0):", heap.Remove(h, 0))
	var out []int
	for h.Len() > 0 {
		out = append(out, heap.Pop(h).(int))
	}
	fmt.Println("Pop order:", out)
	h2 := &IntHeap{5, 2, 8}
	fmt.Println("h2.Pop() without heap.Init (method, not heap.Pop):", h2.Pop(), "remaining", *h2)

	section("container/list")
	l := list.New()
	a := l.PushBack("a")
	l.PushBack("b")
	c := l.PushBack("c")
	l.MoveToFront(c)
	var items []string
	for e := l.Front(); e != nil; e = e.Next() {
		items = append(items, e.Value.(string))
	}
	fmt.Println("after MoveToFront(c):", items, "Len", l.Len())
	other := list.New()
	x := other.PushBack("x")
	fmt.Println("l.Remove(element of another list) returns:", l.Remove(x), "l.Len", l.Len(), "other.Len", other.Len())
	l.Remove(a)
	fmt.Println("after Remove(a): Len", l.Len(), "a.Next()==nil:", a.Next() == nil)
	var zl list.List
	zl.PushBack(1)
	fmt.Println("zero-value list usable, Len:", zl.Len())

	section("container/ring")
	r := ring.New(4)
	for i := 0; i < r.Len(); i++ {
		r.Value = i
		r = r.Next()
	}
	var rv []any
	r.Do(func(v any) { rv = append(rv, v) })
	fmt.Println("ring.New(4) values via Do:", rv, "Len", r.Len())
	fmt.Println("r.Move(-1).Value:", r.Move(-1).Value)
	removed := r.Unlink(2)
	fmt.Println("Unlink(2): removed Len", removed.Len(), "remaining Len", r.Len())

	section("hash/maphash")
	s1, s2 := maphash.MakeSeed(), maphash.MakeSeed()
	fmt.Println("same seed, same string equal:", maphash.String(s1, "go") == maphash.String(s1, "go"))
	fmt.Println("different seeds differ:", maphash.String(s1, "go") != maphash.String(s2, "go"))
	type key struct {
		A int
		B string
	}
	fmt.Println("Comparable(struct) equal for equal values:", maphash.Comparable(s1, key{1, "x"}) == maphash.Comparable(s1, key{1, "x"}))
	var mh1, mh2 maphash.Hash
	mh1.WriteString("go")
	mh2.WriteString("go")
	fmt.Println("two zero-value Hash objects agree:", mh1.Sum64() == mh2.Sum64())
	var mh3 maphash.Hash
	mh3.SetSeed(s1)
	mh3.WriteString("g")
	mh3.WriteString("o")
	fmt.Println("Hash with seed s1, written in two parts, equals String(s1, \"go\"):", mh3.Sum64() == maphash.String(s1, "go"))
	fmt.Printf("this run: String(s1,\"go\")=%#x (random per process)\n", maphash.String(s1, "go"))

	section("hash/fnv, hash/crc32, hash/crc64")
	f32 := fnv.New32a()
	f32.Write([]byte("hello"))
	f64 := fnv.New64a()
	f64.Write([]byte("hello"))
	fmt.Printf("fnv32a(hello)=%#08x fnv64a(hello)=%#016x\n", f32.Sum32(), f64.Sum64())
	fmt.Printf("crc32.ChecksumIEEE(hello)=%#08x\n", crc32.ChecksumIEEE([]byte("hello")))
	fmt.Printf("crc32 Castagnoli(hello)=%#08x\n", crc32.Checksum([]byte("hello"), crc32.MakeTable(crc32.Castagnoli)))
	fmt.Printf("crc64 ISO(hello)=%#016x ECMA(hello)=%#016x\n",
		crc64.Checksum([]byte("hello"), crc64.MakeTable(crc64.ISO)), crc64.Checksum([]byte("hello"), crc64.MakeTable(crc64.ECMA)))
	inc := crc32.Update(crc32.ChecksumIEEE([]byte("hel")), crc32.IEEETable, []byte("lo"))
	fmt.Printf("crc32 Update in two parts=%#08x\n", inc)
	fmt.Printf("fnv32a Sum(nil) bytes (big-endian)=%x\n", f32.Sum(nil))

	section("math/big")
	fact := new(big.Int).MulRange(1, 30)
	fmt.Println("30! =", fact, "BitLen", fact.BitLen())
	z := big.NewInt(2)
	z.Exp(z, big.NewInt(100), big.NewInt(1_000_000_007))
	fmt.Println("2^100 mod 1e9+7 =", z)
	xx := big.NewInt(10)
	yy := xx // copies the pointer: same value
	yy.Add(yy, big.NewInt(5))
	fmt.Println("yy := xx; yy.Add(yy,5) -> xx =", xx, "(shared)")
	var cp big.Int
	cp.Set(xx)
	cp.Add(&cp, big.NewInt(1))
	fmt.Println("cp.Set(xx); cp.Add(...) -> xx =", xx, "cp =", &cp)
	rat := new(big.Rat).Add(big.NewRat(1, 3), big.NewRat(1, 6))
	fmt.Println("1/3 + 1/6 =", rat, "RatString", rat.RatString())
	f := new(big.Float).SetPrec(200).SetInt64(1)
	f.Quo(f, big.NewFloat(3).SetPrec(200))
	fmt.Println("1/3 with prec 200:", f.Text('g', 40))
	fmt.Println("0.1 as float64 into big.Float:", new(big.Float).SetFloat64(0.1).Text('g', 30))
	_, ok := new(big.Int).SetString("0x1f", 0)
	n, _ := new(big.Int).SetString("0x1f", 0)
	fmt.Println("SetString(\"0x1f\", 0):", n, ok)
	_, ok = new(big.Int).SetString("12a", 10)
	fmt.Println("SetString(\"12a\", 10) ok:", ok)

	section("math/bits")
	fmt.Println("OnesCount(255):", bits.OnesCount(255), "LeadingZeros64(1):", bits.LeadingZeros64(1), "TrailingZeros(8):", bits.TrailingZeros(8), "Len(8):", bits.Len(8))
	fmt.Printf("RotateLeft8(0b00010001, 1)=%08b RotateLeft8(.., -1)=%08b Reverse8(0b00000001)=%08b\n", bits.RotateLeft8(0b00010001, 1), bits.RotateLeft8(0b00010001, -1), bits.Reverse8(1))
	sum, carry := bits.Add64(^uint64(0), 1, 0)
	fmt.Println("Add64(MaxUint64, 1, 0): sum", sum, "carry", carry)
	hi, lo := bits.Mul64(1<<63, 4)
	fmt.Println("Mul64(1<<63, 4): hi", hi, "lo", lo)
	fmt.Println("ReverseBytes32(0x01020304):", fmt.Sprintf("%#x", bits.ReverseBytes32(0x01020304)), "UintSize:", bits.UintSize)
	func() {
		defer func() { fmt.Println("Div64(1, 0, 1) (hi >= y) panics:", recover()) }()
		bits.Div64(1, 0, 1)
	}()

	section("compress/gzip")
	data := []byte(strings.Repeat("hello gzip ", 100))
	var noClose bytes.Buffer
	zw := gzip.NewWriter(&noClose)
	zw.Write(data)
	zw.Flush() // flushed but not closed: no footer
	_, err := readAll(noClose.Bytes(), true)
	fmt.Println("Flush without Close, then read:", err)
	var good bytes.Buffer
	zw = gzip.NewWriter(&good)
	zw.Name = "hello.txt"
	zw.ModTime = time.Date(2026, 12, 4, 0, 0, 0, 0, time.UTC)
	zw.Write(data)
	fmt.Println("Close error:", zw.Close())
	b := good.Bytes()
	fmt.Printf("header magic %x, CM %d; len(data)=%d len(gzip)=%d\n", b[:2], b[2], len(data), len(b))
	foot := b[len(b)-8:]
	fmt.Printf("footer CRC32 (LE) %#08x == crc32.ChecksumIEEE(data) %#08x; ISIZE (LE) %d\n",
		binary.LittleEndian.Uint32(foot[:4]), crc32.ChecksumIEEE(data), binary.LittleEndian.Uint32(foot[4:]))
	zr, _ := gzip.NewReader(bytes.NewReader(b))
	fmt.Println("reader Header.Name:", zr.Name, "ModTime:", zr.ModTime.UTC())
	bad := append([]byte(nil), b...)
	bad[len(bad)-8] ^= 0xff
	_, err = readAll(bad, true)
	fmt.Println("corrupted CRC in footer:", err)
	_, err = readAll(b[:len(b)-4], true)
	fmt.Println("truncated by 4 bytes:", err)
	two := append(gz([]byte("first|")), gz([]byte("second"))...)
	out1, err := readAll(two, true)
	fmt.Printf("two members, default (multistream): %q err=%v\n", out1, err)
	out2, err := readAll(two, false)
	fmt.Printf("two members, Multistream(false): %q err=%v\n", out2, err)
	_, err = gzip.NewReader(bytes.NewReader([]byte("not gzip")))
	fmt.Println("NewReader on non-gzip:", err)
	_, err = gzip.NewWriterLevel(io.Discard, 10)
	fmt.Println("NewWriterLevel(10):", err)

	section("archive/zip and archive/tar")
	var zb bytes.Buffer
	zwr := zip.NewWriter(&zb)
	for _, name := range []string{"ok/a.txt", "../evil.txt", "/abs.txt"} {
		w, err := zwr.Create(name)
		if err != nil {
			fmt.Println("zip Create", name, err)
			continue
		}
		io.WriteString(w, "x")
	}
	fmt.Println("zip Close:", zwr.Close())
	zrd, err := zip.NewReader(bytes.NewReader(zb.Bytes()), int64(zb.Len()))
	fmt.Println("zip.NewReader with ../ and / names: err =", err, "errors.Is(err, zip.ErrInsecurePath):", errors.Is(err, zip.ErrInsecurePath))
	if zrd != nil {
		for _, f := range zrd.File {
			fmt.Printf("  entry %q\n", f.Name)
		}
		_, err = zrd.Open("../evil.txt")
		fmt.Println("  fs.FS Open(\"../evil.txt\"):", err)
	}
	var tb bytes.Buffer
	tw := tar.NewWriter(&tb)
	for _, name := range []string{"ok/a.txt", "../evil.txt"} {
		tw.WriteHeader(&tar.Header{Name: name, Mode: 0o644, Size: 1})
		tw.Write([]byte("x"))
	}
	tw.Close()
	tr := tar.NewReader(&tb)
	for {
		hd, err := tr.Next()
		if err == io.EOF {
			break
		}
		if hd != nil {
			fmt.Printf("tar Next: %q err=%v errors.Is(err, tar.ErrInsecurePath)=%v\n", hd.Name, err, errors.Is(err, tar.ErrInsecurePath))
		} else {
			fmt.Println("tar Next error:", err)
			break
		}
	}
	fmt.Println("GODEBUG:", os.Getenv("GODEBUG"))
}

func gz(p []byte) []byte {
	var b bytes.Buffer
	w := gzip.NewWriter(&b)
	w.Write(p)
	w.Close()
	return b.Bytes()
}

func readAll(b []byte, multi bool) ([]byte, error) {
	zr, err := gzip.NewReader(bytes.NewReader(b))
	if err != nil {
		return nil, err
	}
	zr.Multistream(multi)
	return io.ReadAll(zr)
}
