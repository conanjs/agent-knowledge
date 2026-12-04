package golden

import "fmt"

type Line struct {
	SKU string
	Qty int
}

func Render(ls []Line) string {
	s := ""
	for _, l := range ls {
		s += fmt.Sprintf("%-9s%4d\n", l.SKU, l.Qty)
	}
	return s
}
