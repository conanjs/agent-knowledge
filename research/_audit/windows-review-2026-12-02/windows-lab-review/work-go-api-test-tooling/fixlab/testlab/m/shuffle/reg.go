package shuffle

var reg []string

func Register(s string) { reg = append(reg, s) }
func Count() int        { return len(reg) }
