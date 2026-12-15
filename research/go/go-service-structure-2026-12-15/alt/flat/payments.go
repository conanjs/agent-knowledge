package shop

import "errors"

var errDeclined = errors.New("declined")

func authorize(amount int) error {
	if amount > 1000 {
		return errDeclined
	}
	return nil
}
