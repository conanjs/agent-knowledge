package greet

import (
	"fmt"
	"lab.example/fmtlab/internal/greet/words"
	"strings"
)

// G greets.
func G() string { return fmt.Sprint(words.Hi, strings.ToUpper("x")) }
