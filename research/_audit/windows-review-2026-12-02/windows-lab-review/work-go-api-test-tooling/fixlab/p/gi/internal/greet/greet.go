package greet

import (
	"fmt"
	"lab.example/fmtlab/internal/greet/words"
	"strings"
)

func Greet(n string) string { return fmt.Sprint(words.Hi, " ", strings.ToUpper(n)) }
