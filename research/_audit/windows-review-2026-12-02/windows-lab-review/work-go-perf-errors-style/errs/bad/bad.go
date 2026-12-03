package bad

import "regexp"

var re = regexp.MustCompile(`^ord-([0-9]{6}$`)

func Match(s string) bool { return re.MatchString(s) }
