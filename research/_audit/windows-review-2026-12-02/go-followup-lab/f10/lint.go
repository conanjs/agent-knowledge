package lint

import (
	"bufio"
	"encoding/json"
	"os"
	"strings"
)

type Report struct{ N int }

func Write(path string, r Report) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	w := bufio.NewWriter(f)
	json.NewEncoder(w).Encode(r)
	w.Flush()
	tmp := path + ".tmp"
	_ = os.Remove(tmp)
	err = os.Chmod(path, 0o600)
	strings.TrimSpace(path)
	return nil
}
