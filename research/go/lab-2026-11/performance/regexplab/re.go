package main

import "regexp"

var orderID = regexp.MustCompile(`^[a-z]+-\d{3,}$`)

func validGlobal(s string) bool { return orderID.MatchString(s) }

func validCompileEach(s string) bool {
	return regexp.MustCompile(`^[a-z]+-\d{3,}$`).MatchString(s)
}
