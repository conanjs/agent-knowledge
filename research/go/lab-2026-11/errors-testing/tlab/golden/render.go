package golden

import (
	"fmt"
	"strings"
)

type Line struct {
	SKU string
	Qty int
}

func Render(lines []Line) string {
	var b strings.Builder
	for _, l := range lines {
		fmt.Fprintf(&b, "%-8s %3d\n", l.SKU, l.Qty)
	}
	return b.String()
}
