package b

import "a"

func Use() {
	a.Wait() // want "call to a.Wait, which calls time.Sleep"
	a.Fine()
}
