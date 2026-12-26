package sqlite_test

import (
	"context"
	"errors"
	"path/filepath"
	"testing"

	"github.com/kertin9912/rewind"
	"github.com/kertin9912/rewind/store/sqlite"
)

func TestStorePersistsAcrossReopen(t *testing.T) {
	ctx := context.Background()
	path := filepath.Join(t.TempDir(), "rewind.db")

	store, err := sqlite.Open(path)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}

	ev, err := store.Append(ctx, "run_1", rewind.KindRunCreated, rewind.RunCreated{Goal: "g", Model: "m"})
	if err != nil {
		t.Fatalf("append run_created: %v", err)
	}
	if ev.Seq != 1 {
		t.Fatalf("first seq = %d, want 1", ev.Seq)
	}
	ev, err = store.Append(ctx, "run_1", rewind.KindRunCompleted, rewind.RunCompleted{Final: "done"})
	if err != nil {
		t.Fatalf("append run_completed: %v", err)
	}
	if ev.Seq != 2 {
		t.Fatalf("second seq = %d, want 2", ev.Seq)
	}

	if _, err := store.Append(ctx, "missing", rewind.KindRunCompleted, rewind.RunCompleted{}); !errors.Is(err, rewind.ErrRunNotFound) {
		t.Fatalf("append to missing run error = %v, want ErrRunNotFound", err)
	}
	if _, err := store.Append(ctx, "run_1", rewind.KindRunCreated, rewind.RunCreated{Goal: "again"}); err == nil {
		t.Fatal("duplicate run_created should fail")
	}
	if err := store.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	reopened, err := sqlite.Open(path)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	t.Cleanup(func() { _ = reopened.Close() })

	events, err := reopened.Events(ctx, "run_1")
	if err != nil {
		t.Fatalf("Events: %v", err)
	}
	if len(events) != 2 || events[0].Kind != rewind.KindRunCreated || events[1].Kind != rewind.KindRunCompleted {
		t.Fatalf("unexpected events after reopen: %+v", events)
	}
	if events[0].Time.IsZero() {
		t.Fatal("event time was not restored")
	}

	runs, err := reopened.ListRuns(ctx)
	if err != nil {
		t.Fatalf("ListRuns: %v", err)
	}
	if len(runs) != 1 || runs[0].ID != "run_1" || runs[0].Goal != "g" {
		t.Fatalf("unexpected runs: %+v", runs)
	}

	if _, err := reopened.Events(ctx, "missing"); !errors.Is(err, rewind.ErrRunNotFound) {
		t.Fatalf("Events(missing) error = %v, want ErrRunNotFound", err)
	}
}
