package doclab_test

import (
	"fmt"
	"testing"
	"testing/synctest"
	"time"

	"example.com/golab/doclab"
)

func ExampleAdd() {
	fmt.Println(doclab.Add(2, 3))
	// Output:
	// 5
}

func ExampleAdd_unordered() {
	fmt.Println("b")
	fmt.Println("a")
	// Unordered output:
	// a
	// b
}

func ExampleAdd_noOutput() {
	panic("would crash if executed")
}

func TestExportTestBridge(t *testing.T) {
	if got := doclab.HelperHiddenForTest(); got != 7 {
		t.Errorf("HelperHiddenForTest() = %d, want 7", got)
	}
}

func TestSynctestInstantSleep(t *testing.T) {
	start := time.Now()
	synctest.Test(t, func(t *testing.T) {
		time.Sleep(10 * time.Second)
	})
	elapsed := time.Since(start)
	t.Logf("10s fake sleep took real=%v", elapsed)
	if elapsed > time.Second {
		t.Errorf("synctest sleep took too long: %v", elapsed)
	}
}

func TestSetenvParallelPanic(t *testing.T) {
	t.Parallel()
	defer func() {
		r := recover()
		t.Logf("t.Setenv in parallel test panicked: %v", r)
		if r == nil {
			t.Errorf("expected panic from t.Setenv with t.Parallel")
		}
	}()
	t.Setenv("GOLAB_TEST", "1")
}

func TestChdirParallelPanic(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	defer func() {
		r := recover()
		t.Logf("t.Chdir in parallel test panicked: %v", r)
		if r == nil {
			t.Errorf("expected panic from t.Chdir with t.Parallel")
		}
	}()
	t.Chdir(dir)
}
