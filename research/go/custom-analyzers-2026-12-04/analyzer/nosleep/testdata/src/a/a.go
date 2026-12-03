package a

import "time"

func Wait() { // want Wait:"sleeps"
	time.Sleep(time.Millisecond) // want "time.Sleep in non-test code"
}

func Fine() {}
