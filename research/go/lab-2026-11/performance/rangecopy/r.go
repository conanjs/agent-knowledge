package main

type Rec struct {
	ID    int64
	Score float64
	Pad   [30]int64 // 256 bytes in total
}

var recs = make([]Rec, 100_000)

// The loop variable r is a 256-byte copy of each element.
func sumByValue(rs []Rec) (t float64) {
	for _, r := range rs {
		t += r.Score
	}
	return
}

func sumByIndex(rs []Rec) (t float64) {
	for i := range rs {
		t += rs[i].Score
	}
	return
}

func sumByPointer(rs []Rec) (t float64) {
	for i := range rs {
		r := &rs[i]
		t += r.Score
	}
	return
}

//go:noinline
func score(r Rec) float64 { return r.Score + float64(r.Pad[29]) }

// The copy is passed to a function that is not inlined.
func sumCallByValue(rs []Rec) (t float64) {
	for _, r := range rs {
		t += score(r)
	}
	return
}

// Indexing does not help when the element is still passed by value.
func sumCallByIndexValue(rs []Rec) (t float64) {
	for i := range rs {
		t += score(rs[i])
	}
	return
}

//go:noinline
func scorePtr(r *Rec) float64 { return r.Score + float64(r.Pad[29]) }

func sumCallByPointer(rs []Rec) (t float64) {
	for i := range rs {
		t += scorePtr(&rs[i])
	}
	return
}
