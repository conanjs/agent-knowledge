package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"strings"
)

type Report struct {
	Name  string
	Lines []string
}

func saveUnchecked(path string, r Report) error {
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

func saveChecked(path string, r Report) (err error) {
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
	tmp := path + ".tmp"
	_ = os.Remove(tmp) // best effort: the file may already be gone
	return nil
}

func reassigned() error {
	_, err := os.Stat("/a")
	_, err = os.Stat("/b")
	return err
}

func pointless(s string) {
	strings.ToUpper(s)
}

type step struct{ path string }

func readFile(path string) error {
	_, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("failed to read file %s: %w", path, err)
	}
	return nil
}

func loadSettings(path string) error {
	if err := readFile(path); err != nil {
		return fmt.Errorf("failed to load settings from %s: %w", path, err)
	}
	return nil
}

func startServer() error {
	if err := loadSettings("/etc/app/settings.json"); err != nil {
		return fmt.Errorf("failed to start server: %w", err)
	}
	return nil
}

func loadSettings2(tenant string) error {
	_, err := os.ReadFile("/etc/app/settings.json")
	if err != nil {
		return fmt.Errorf("load settings for tenant %q: %w", tenant, err)
	}
	return nil
}

func startServer2() error {
	if err := loadSettings2("t-42"); err != nil {
		return fmt.Errorf("start server: %w", err)
	}
	return nil
}

var errCfg = errors.New("Config file missing.")

func styled(err error) error { return fmt.Errorf("Failed to load config: %w", err) }

func main() {
	big := Report{Name: "r", Lines: make([]string, 2000)}
	for i := range big.Lines {
		big.Lines[i] = strings.Repeat("x", 20)
	}
	fmt.Println("unchecked:", saveUnchecked("/dev/full", big))
	fmt.Println("checked:", saveChecked("/dev/full", big))
	e1, e2 := startServer(), startServer2()
	fmt.Printf("%s (%d bytes, ErrNotExist=%v)\n", e1, len(e1.Error()), errors.Is(e1, fs.ErrNotExist))
	fmt.Printf("%s (%d bytes, ErrNotExist=%v)\n", e2, len(e2.Error()), errors.Is(e2, fs.ErrNotExist))
	_ = reassigned()
	pointless("x")
	_ = errCfg
	_ = styled
	_, err := os.Open("/nope")
	fmt.Println("os.IsNotExist(wrapped):", os.IsNotExist(fmt.Errorf("x: %w", err)), "errors.Is:", errors.Is(fmt.Errorf("x: %w", err), fs.ErrNotExist))
}
