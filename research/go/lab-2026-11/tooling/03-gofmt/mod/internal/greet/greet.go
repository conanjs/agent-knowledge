package greet

import (
	"fmt"
	"lab.example/fmtlab/internal/greet/words"
	"strings"
)

// Hello greets name.
func Hello(name string) string {
	return fmt.Sprintf("%s, %s", words.Hi, strings.ToUpper(name))
}
