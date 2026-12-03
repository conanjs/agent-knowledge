package lab

type Rec struct {
	ID    int64
	Score int64
	Pad   [30]int64
} // 256 bytes

func sumValue(rs []Rec) int64 {
	var t int64
	for _, r := range rs {
		t += r.Score
	}
	return t
}

func sumIndex(rs []Rec) int64 {
	var t int64
	for i := range rs {
		t += rs[i].Score
	}
	return t
}

func sumPtr(rs []Rec) int64 {
	var t int64
	for i := range rs {
		r := &rs[i]
		t += r.Score
	}
	return t
}

//go:noinline
func score(r Rec) int64 { return r.Score }

//go:noinline
func scorePtr(r *Rec) int64 { return r.Score }

func sumCallValue(rs []Rec) int64 {
	var t int64
	for _, r := range rs {
		t += score(r)
	}
	return t
}

func sumCallIndex(rs []Rec) int64 {
	var t int64
	for i := range rs {
		t += score(rs[i])
	}
	return t
}

func sumCallPtr(rs []Rec) int64 {
	var t int64
	for i := range rs {
		t += scorePtr(&rs[i])
	}
	return t
}
