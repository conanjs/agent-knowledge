package main

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"
)

func compile(p string) {
	_, err := regexp.Compile(p)
	if len(p) > 40 {
		p = p[:20] + "..."
	}
	fmt.Printf("Compile(%q): err=%v\n", p, err)
}

func main() {
	fmt.Println("== what compiles")
	compile(`(a)\1`)
	compile(`a(?=b)`)
	compile(`(?<!a)b`)
	compile(`a{1000}`)
	compile(`a{1001}`)
	compile(strings.Repeat("(", 3000) + "a" + strings.Repeat(")", 3000))
	compile(strings.Repeat("(", 3000))
	compile(`(`)
	func() {
		defer func() { fmt.Printf("MustCompile(\"(\") panic: %v\n", recover()) }()
		regexp.MustCompile(`(`)
	}()

	fmt.Println("== finding")
	s := "ann@example.com, bob@test.com"
	re := regexp.MustCompile(`(\w+)@(\w+)\.com`)
	fmt.Printf("FindString %q\n", re.FindString(s))
	fmt.Printf("FindAllString -1 %q\n", re.FindAllString(s, -1))
	fmt.Printf("FindAllString 1 %q\n", re.FindAllString(s, 1))
	fmt.Printf("FindStringSubmatch %q\n", re.FindStringSubmatch(s))
	fmt.Printf("FindAllStringSubmatchIndex %v\n", re.FindAllStringSubmatchIndex(s, -1))
	fmt.Printf("FindString nomatch %q\n", re.FindString("none"))
	fmt.Printf("FindStringSubmatch nomatch %#v\n", re.FindStringSubmatch("none"))
	m1, _ := regexp.MatchString("[0-9]+", "abc123def")
	m2, _ := regexp.MatchString("^[0-9]+$", "abc123def")
	fmt.Println("MatchString", m1, m2)

	fmt.Println("== named groups")
	ng := regexp.MustCompile(`(?P<year>\d{4})-(?<month>\d{2})`)
	fmt.Printf("SubexpNames %q NumSubexp %d SubexpIndex(month) %d -> %q SubexpIndex(day) %d\n",
		ng.SubexpNames(), ng.NumSubexp(), ng.SubexpIndex("month"), ng.FindStringSubmatch("2026-12")[ng.SubexpIndex("month")], ng.SubexpIndex("day"))

	fmt.Println("== replacing")
	r2 := regexp.MustCompile(`(\w+)@\w+\.com`)
	fmt.Printf("$1x %q\n", r2.ReplaceAllString(s, "$1x"))
	fmt.Printf("${1}x %q\n", r2.ReplaceAllString(s, "${1}x"))
	fmt.Printf("named %q\n", ng.ReplaceAllString("2026-12", "${month}/${year}"))
	fmt.Printf("literal %q\n", r2.ReplaceAllLiteralString(s, "$1"))
	d := regexp.MustCompile(`\d+`)
	fmt.Printf("$$$0 %q\n", d.ReplaceAllString("costs 5", "$$$0"))
	fmt.Printf("func %q\n", d.ReplaceAllStringFunc("a1 b22", strings.ToUpper))

	fmt.Println("== semantics")
	lf := regexp.MustCompile(`a(|b)`)
	fmt.Printf("leftmost-first %q\n", lf.FindString("ab"))
	lf.Longest()
	fmt.Printf("longest %q\n", lf.FindString("ab"))
	fmt.Printf("a+? %q\n", regexp.MustCompile(`a+?`).FindString("aaa"))
	fmt.Println("(?i)go", regexp.MustCompile(`(?i)go`).MatchString("GoLang"))
	fmt.Printf("\\d %q\n", regexp.MustCompile(`\d`).FindAllString("٣3", -1))
	fmt.Printf("\\pN %q\n", regexp.MustCompile(`\pN`).FindAllString("٣3", -1))
	fmt.Printf("\\bcaf\\b %q\n", regexp.MustCompile(`\bcaf\b`).FindAllString("un café", -1))
	fmt.Printf("a.b %q (?s) %q\n", regexp.MustCompile(`a.b`).FindString("a\nb"), regexp.MustCompile(`(?s)a.b`).FindString("a\nb"))
	fmt.Printf("^\\w+ %q (?m) %q\n", regexp.MustCompile(`^\w+`).FindAllString("one\ntwo", -1), regexp.MustCompile(`(?m)^\w+`).FindAllString("one\ntwo", -1))
	fmt.Println("QuoteMeta", regexp.QuoteMeta("1.5+2*[x]"))
	fmt.Printf("Split %q\n", regexp.MustCompile(`[0-9]+`).Split("a1b22c", -1))

	fmt.Println("== cost")
	in := strings.Repeat("a", 100000) + "!"
	t0 := time.Now()
	ok := regexp.MustCompile(`(a+)+$`).MatchString(in)
	fmt.Println("(a+)+$", ok, time.Since(t0).Round(time.Millisecond))
	fmt.Printf("invalid utf8 %q\n", regexp.MustCompile(`\x{FFFD}`).FindAllString("a\xffb", -1))

	fmt.Println("== json")
	var cfg struct{ R *regexp.Regexp }
	err := json.Unmarshal([]byte(`{"R":"^v[0-9]+$"}`), &cfg)
	fmt.Println("decode", err, cfg.R.MatchString("v12"), cfg.R.String())
	var bad struct{ R *regexp.Regexp }
	fmt.Println("bad", json.Unmarshal([]byte(`{"R":"("}`), &bad))
}
