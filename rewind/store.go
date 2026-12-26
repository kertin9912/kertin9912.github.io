package rewind

import (
	"context"
	"errors"
	"time"
)

// ErrRunNotFound is returned when a run has no journal entries.
var ErrRunNotFound = errors.New("rewind: run not found")

// Store is the append-only journal backend.
//
// Append must allocate the next contiguous Seq for runID atomically and
// persist the event before returning. Implementations must be safe for
// sequential use from one process; Rewind does not claim multi-writer safety.
type Store interface {
	// Append stores one event. When kind is KindRunCreated, the store also
	// creates the run record (goal, created time).
	Append(ctx context.Context, runID string, kind EventKind, payload any) (Event, error)
	// Events returns all events for a run in sequence order. It returns
	// ErrRunNotFound when the run has no events.
	Events(ctx context.Context, runID string) ([]Event, error)
	// ListRuns returns runs ordered by creation time, newest first.
	ListRuns(ctx context.Context) ([]RunSummary, error)
	Close() error
}

// RunSummary is the metadata shown by `rewind runs`.
type RunSummary struct {
	ID        string    `json:"id"`
	Goal      string    `json:"goal"`
	CreatedAt time.Time `json:"created_at"`
}
