package main

import (
	"golang.org/x/mod/semver"
	"golang.org/x/sync/errgroup"
)

var _ errgroup.Group

func main() { println(semver.IsValid("v1.0.0")) }
