// Package flow is a lab.
package flow

import (
	"fmt"
	"os"
)

// Load reads a file with the success path indented.
func Load(name string) ([]byte, error) {
	b, err := os.ReadFile(name)
	if err == nil {
		fmt.Println("read", len(b))
		b = append(b, '\n')
		return b, nil
	} else {
		return nil, err
	}
}

// Load2 has the success path indented and no else.
func Load2(name string) error {
	f, err := os.Open(name)
	if err == nil {
		fmt.Println("open")
		f.Close()
	} else {
		return err
	}
	return nil
}