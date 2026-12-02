package main

import (
	"fmt"
	"regexp"
	"runtime"
)

// N15: which Go release accepts the (?<name>re) named-group form?
func main() {
	fmt.Println(runtime.Version())
	for _, p := range []string{`(?P<year>\d{4})`, `(?<year>\d{4})`, `(?<!a)b`} {
		re, err := regexp.Compile(p)
		if err != nil {
			fmt.Printf("%-16s error: %v\n", p, err)
			continue
		}
		fmt.Printf("%-16s ok, SubexpNames %q\n", p, re.SubexpNames())
	}
}
