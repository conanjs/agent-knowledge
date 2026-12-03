// The regexp package: RE2 syntax, matching and replacing, and its gotchas.
package main

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"
)

func main() {
	fmt.Println("-- syntax RE2 rejects")
	for _, p := range []string{`(a)\1`, `a(?=b)`, `(?<!a)b`, `a{1001}`, strings.Repeat("(", 1001) + strings.Repeat(")", 1001), `(`} {
		_, err := regexp.Compile(p)
		show := p
		if len(show) > 20 {
			show = show[:10] + "…"
		}
		fmt.Printf("Compile(%q): %v\n", show, err)
	}
	func() {
		defer func() { fmt.Println("MustCompile(\"(\") panics:", recover()) }()
		regexp.MustCompile(`(`)
	}()

	fmt.Println("-- matching")
	fmt.Println(`MatchString("[0-9]+", "abc123def"):`, regexp.MustCompile(`[0-9]+`).MatchString("abc123def"))
	fmt.Println(`MatchString("^[0-9]+$", "abc123def"):`, regexp.MustCompile(`^[0-9]+$`).MatchString("abc123def"))
	re := regexp.MustCompile(`(\w+)@(\w+)\.com`)
	s := "ann@example.com, bob@test.com"
	fmt.Printf("FindString: %q\n", re.FindString(s))
	fmt.Printf("FindAllString(s, -1): %q\n", re.FindAllString(s, -1))
	fmt.Printf("FindAllString(s, 1): %q\n", re.FindAllString(s, 1))
	fmt.Printf("FindStringSubmatch: %q\n", re.FindStringSubmatch(s))
	fmt.Printf("FindAllStringSubmatchIndex: %v\n", re.FindAllStringSubmatchIndex(s, -1))
	fmt.Printf("FindString no match: %q, FindStringSubmatch no match: %v (nil=%v)\n",
		re.FindString("none"), re.FindStringSubmatch("none"), re.FindStringSubmatch("none") == nil)

	named := regexp.MustCompile(`(?P<year>\d{4})-(?<month>\d{2})`)
	m := named.FindStringSubmatch("due 2026-12")
	fmt.Printf("SubexpNames: %q NumSubexp: %d\n", named.SubexpNames(), named.NumSubexp())
	fmt.Printf("SubexpIndex(\"month\")=%d -> %q; SubexpIndex(\"day\")=%d\n", named.SubexpIndex("month"), m[named.SubexpIndex("month")], named.SubexpIndex("day"))

	fmt.Println("-- replacing")
	fmt.Printf("ReplaceAllString $1x:    %q\n", re.ReplaceAllString(s, "$1x"))
	fmt.Printf("ReplaceAllString ${1}x:  %q\n", re.ReplaceAllString(s, "${1}x"))
	fmt.Printf("ReplaceAllString $2/$1 named: %q\n", named.ReplaceAllString("2026-12", "${month}/${year}"))
	fmt.Printf("ReplaceAllLiteralString $1: %q\n", re.ReplaceAllLiteralString(s, "$1"))
	fmt.Printf("ReplaceAllString $$ : %q\n", regexp.MustCompile(`\d+`).ReplaceAllString("costs 5", "$$$0"))
	fmt.Printf("ReplaceAllStringFunc: %q\n", regexp.MustCompile(`\d+`).ReplaceAllStringFunc("a1 b22", strings.ToUpper))

	fmt.Println("-- QuoteMeta and Split")
	fmt.Printf("QuoteMeta(\"1.5+2*[x]\"): %q\n", regexp.QuoteMeta("1.5+2*[x]"))
	fmt.Printf("Split(\"a1b22c\", -1) on [0-9]+: %q\n", regexp.MustCompile(`[0-9]+`).Split("a1b22c", -1))

	fmt.Println("-- leftmost-first and Longest")
	lf := regexp.MustCompile(`a(|b)`)
	fmt.Printf("a(|b) on \"ab\": %q\n", lf.FindString("ab"))
	lf.Longest()
	fmt.Printf("after Longest(): %q\n", lf.FindString("ab"))
	fmt.Printf("lazy a+? on \"aaa\": %q\n", regexp.MustCompile(`a+?`).FindString("aaa"))

	fmt.Println("-- flags and classes")
	fmt.Println(`(?i)go on "GoLang":`, regexp.MustCompile(`(?i)go`).MatchString("GoLang"))
	fmt.Printf("\\d on \"٣3\": %q; \\pN: %q\n", regexp.MustCompile(`\d`).FindAllString("٣3", -1), regexp.MustCompile(`\pN`).FindAllString("٣3", -1))
	fmt.Printf("\\bcafé\\b on \"un café\": %q\n", regexp.MustCompile(`\bcaf\b`).FindAllString("un café", -1))
	fmt.Printf("dot and newline: %q vs (?s): %q\n", regexp.MustCompile(`a.b`).FindString("a\nb"), regexp.MustCompile(`(?s)a.b`).FindString("a\nb"))
	fmt.Printf("^ without (?m): %q, with (?m): %q\n", regexp.MustCompile(`^\w+`).FindAllString("one\ntwo", -1), regexp.MustCompile(`(?m)^\w+`).FindAllString("one\ntwo", -1))

	fmt.Println("-- linear time")
	evil := regexp.MustCompile(`(a+)+$`)
	for _, n := range []int{10_000, 100_000} {
		in := strings.Repeat("a", n) + "!"
		t := time.Now()
		ok := evil.MatchString(in)
		fmt.Printf("(a+)+$ on %d a's and '!': %v in %v\n", n, ok, time.Since(t).Round(time.Millisecond))
	}

	fmt.Println("-- JSON (TextMarshaler, Go 1.21)")
	var cfg struct{ Pattern *regexp.Regexp }
	err := json.Unmarshal([]byte(`{"Pattern":"^v[0-9]+$"}`), &cfg)
	fmt.Println("decoded:", cfg.Pattern, err, cfg.Pattern.MatchString("v12"))
	err = json.Unmarshal([]byte(`{"Pattern":"("}`), &cfg)
	fmt.Println("bad pattern:", err)
	fmt.Println("String():", regexp.MustCompile(`a\d+`).String())
}
