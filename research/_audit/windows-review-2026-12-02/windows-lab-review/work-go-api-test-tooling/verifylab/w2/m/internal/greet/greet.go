package greet

import (
	"fmt"
	"strings"

	"lab.example/fmtlab/internal/greet/words"
)

// G greets.
func G() string { return fmt.Sprint(words.Hi, strings.ToUpper("x")) }
