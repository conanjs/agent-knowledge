// e2-wrap-messages: what the final message looks like after three layers of wrapping.
package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"strings"
)

// Repetitive: every layer says "failed to" and repeats the path that os already put in the message.
func readConfigBad(path string) ([]byte, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read file %s: %w", path, err)
	}
	return b, nil
}

func loadSettingsBad(path string) error {
	if _, err := readConfigBad(path); err != nil {
		return fmt.Errorf("failed to load settings from %s: %w", path, err)
	}
	return nil
}

func startBad(path string) error {
	if err := loadSettingsBad(path); err != nil {
		return fmt.Errorf("error: failed to start server: %w", err)
	}
	return nil
}

// Each layer adds only what the layer below did not know.
func readConfig(path string) ([]byte, error) {
	return os.ReadFile(path) // the *fs.PathError already says "open <path>: <reason>"
}

func loadSettings(tenant, path string) error {
	if _, err := readConfig(path); err != nil {
		return fmt.Errorf("load settings for tenant %q: %w", tenant, err)
	}
	return nil
}

func start(tenant, path string) error {
	if err := loadSettings(tenant, path); err != nil {
		return fmt.Errorf("start server: %w", err)
	}
	return nil
}

func main() {
	const path = "/etc/app/settings.json"
	bad := startBad(path)
	good := start("t-42", path)
	fmt.Printf("repetitive: %d bytes, path %d times, %q %d times\n  %v\n",
		len(bad.Error()), strings.Count(bad.Error(), path), "failed to", strings.Count(bad.Error(), "failed to"), bad)
	fmt.Printf("one fact per layer: %d bytes, path %d times\n  %v\n",
		len(good.Error()), strings.Count(good.Error(), path), good)
	fmt.Println("both still match fs.ErrNotExist:", errors.Is(bad, fs.ErrNotExist), errors.Is(good, fs.ErrNotExist))

	inner := errors.New("open settings.json: no such file or directory")
	atEnd := fmt.Errorf("start server: %w", fmt.Errorf("load settings: %w", inner))
	atFront := fmt.Errorf("%w: start server", fmt.Errorf("%w: load settings", inner))
	fmt.Println("%w at the end:  ", atEnd)
	fmt.Println("%w at the front:", atFront)
}
