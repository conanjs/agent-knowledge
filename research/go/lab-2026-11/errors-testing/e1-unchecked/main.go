// e1-unchecked: an error that nobody checks is a silent data loss.
// /dev/full accepts open but fails every write with ENOSPC (no space left on device).
package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"os"
)

type report struct {
	Items []string `json:"items"`
}

// saveUnchecked drops every error after Create.
func saveUnchecked(path string, r report) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	w := bufio.NewWriter(f)
	json.NewEncoder(w).Encode(r)
	w.Flush()
	return nil
}

// saveChecked checks every error; the deferred Close keeps the first error.
func saveChecked(path string, r report) (err error) {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer func() {
		if cerr := f.Close(); cerr != nil && err == nil {
			err = cerr
		}
	}()
	w := bufio.NewWriter(f)
	if err := json.NewEncoder(w).Encode(r); err != nil {
		return fmt.Errorf("encode report: %w", err)
	}
	if err := w.Flush(); err != nil {
		return fmt.Errorf("flush report: %w", err)
	}
	return nil
}

func step(name string) error {
	if name == "a" {
		return errors.New("step a: broken")
	}
	return nil
}

// overwritten assigns err, then overwrites it before anyone reads it.
func overwritten() error {
	err := step("a")
	err = step("b")
	return err
}

// cleanup discards an error on purpose, and says why.
func cleanup(tmp string) {
	_ = os.Remove(tmp) // best effort: the file may already be gone
}

func main() {
	r := report{Items: []string{"a", "b", "c"}}
	fmt.Println("saveUnchecked(/dev/full):", saveUnchecked("/dev/full", r))
	fmt.Println("saveChecked(/dev/full):  ", saveChecked("/dev/full", r))
	fmt.Println("overwritten():           ", overwritten())
	cleanup("/nonexistent.tmp")
}
