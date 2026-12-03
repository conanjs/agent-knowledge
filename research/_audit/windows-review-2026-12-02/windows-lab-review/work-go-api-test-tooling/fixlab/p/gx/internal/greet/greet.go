package greet

import (
	"lab.example/fmtlab/internal/greet/words"
	"golang.org/x/sync/errgroup"
	"strings"
	"fmt"
	"os"
)

var _ errgroup.Group
var _ = os.Args

func Greet(n string) string { return fmt.Sprint(words.Hi, " ", strings.ToUpper(n)) }
