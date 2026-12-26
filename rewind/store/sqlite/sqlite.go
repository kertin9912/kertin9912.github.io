// Package sqlite implements rewind.Store on top of a single SQLite file.
//
// It uses modernc.org/sqlite, a pure-Go driver, so Rewind builds with
// CGO_ENABLED=0 and ships as one static binary.
package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	_ "modernc.org/sqlite"

	"github.com/kertin9912/rewind"
)

const schema = `
CREATE TABLE IF NOT EXISTS runs (
	id         TEXT PRIMARY KEY,
	goal       TEXT NOT NULL,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
	run_id TEXT NOT NULL REFERENCES runs(id),
	seq    INTEGER NOT NULL,
	kind   TEXT NOT NULL,
	at     INTEGER NOT NULL,
	data   BLOB NOT NULL,
	PRIMARY KEY (run_id, seq)
);

PRAGMA user_version = 1;
`

// Store is a rewind.Store backed by SQLite.
type Store struct {
	db *sql.DB
}

var _ rewind.Store = (*Store)(nil)

// Open opens (or creates) the SQLite database at path and applies the schema.
// Use ":memory:" for an ephemeral database.
func Open(path string) (*Store, error) {
	if path == "" {
		return nil, errors.New("rewind/sqlite: empty database path")
	}

	dsn := path
	if path == ":memory:" {
		dsn = "file::memory:?cache=shared&_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)"
	} else {
		dsn = "file:" + path + "?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=synchronous(NORMAL)&_pragma=foreign_keys(1)"
	}

	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("rewind/sqlite: open: %w", err)
	}
	// One connection keeps sequential writers ordered and makes ":memory:"
	// behave as a single database. Rewind does not use concurrent writers.
	db.SetMaxOpenConns(1)

	if _, err := db.ExecContext(context.Background(), schema); err != nil {
		db.Close()
		return nil, fmt.Errorf("rewind/sqlite: apply schema: %w", err)
	}
	return &Store{db: db}, nil
}

// Append implements rewind.Store.
func (s *Store) Append(ctx context.Context, runID string, kind rewind.EventKind, payload any) (rewind.Event, error) {
	data, err := json.Marshal(payload)
	if err != nil {
		return rewind.Event{}, fmt.Errorf("rewind/sqlite: encode %s: %w", kind, err)
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return rewind.Event{}, fmt.Errorf("rewind/sqlite: begin: %w", err)
	}
	defer tx.Rollback()

	now := time.Now().UTC()
	at := now.UnixNano()

	if kind == rewind.KindRunCreated {
		var created rewind.RunCreated
		if err := json.Unmarshal(data, &created); err != nil {
			return rewind.Event{}, fmt.Errorf("rewind/sqlite: decode run_created: %w", err)
		}
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO runs (id, goal, created_at) VALUES (?, ?, ?)`,
			runID, created.Goal, at,
		); err != nil {
			return rewind.Event{}, fmt.Errorf("rewind/sqlite: insert run %q: %w", runID, err)
		}
	} else {
		var exists int
		err := tx.QueryRowContext(ctx, `SELECT 1 FROM runs WHERE id = ?`, runID).Scan(&exists)
		if errors.Is(err, sql.ErrNoRows) {
			return rewind.Event{}, rewind.ErrRunNotFound
		}
		if err != nil {
			return rewind.Event{}, fmt.Errorf("rewind/sqlite: lookup run: %w", err)
		}
	}

	var seq int64
	if err := tx.QueryRowContext(ctx,
		`SELECT COALESCE(MAX(seq), 0) + 1 FROM events WHERE run_id = ?`, runID,
	).Scan(&seq); err != nil {
		return rewind.Event{}, fmt.Errorf("rewind/sqlite: allocate seq: %w", err)
	}

	if _, err := tx.ExecContext(ctx,
		`INSERT INTO events (run_id, seq, kind, at, data) VALUES (?, ?, ?, ?, ?)`,
		runID, seq, string(kind), at, data,
	); err != nil {
		return rewind.Event{}, fmt.Errorf("rewind/sqlite: insert event: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return rewind.Event{}, fmt.Errorf("rewind/sqlite: commit: %w", err)
	}

	return rewind.Event{Seq: seq, Kind: kind, Time: now, Data: data}, nil
}

// Events implements rewind.Store.
func (s *Store) Events(ctx context.Context, runID string) ([]rewind.Event, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT seq, kind, at, data FROM events WHERE run_id = ? ORDER BY seq`, runID)
	if err != nil {
		return nil, fmt.Errorf("rewind/sqlite: query events: %w", err)
	}
	defer rows.Close()

	var events []rewind.Event
	for rows.Next() {
		var (
			seq  int64
			kind string
			at   int64
			data []byte
		)
		if err := rows.Scan(&seq, &kind, &at, &data); err != nil {
			return nil, fmt.Errorf("rewind/sqlite: scan event: %w", err)
		}
		events = append(events, rewind.Event{
			Seq:  seq,
			Kind: rewind.EventKind(kind),
			Time: time.Unix(0, at).UTC(),
			Data: data,
		})
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("rewind/sqlite: read events: %w", err)
	}
	if len(events) == 0 {
		return nil, rewind.ErrRunNotFound
	}
	return events, nil
}

// ListRuns implements rewind.Store.
func (s *Store) ListRuns(ctx context.Context) ([]rewind.RunSummary, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, goal, created_at FROM runs ORDER BY created_at DESC, id DESC`)
	if err != nil {
		return nil, fmt.Errorf("rewind/sqlite: list runs: %w", err)
	}
	defer rows.Close()

	var runs []rewind.RunSummary
	for rows.Next() {
		var (
			run       rewind.RunSummary
			createdAt int64
		)
		if err := rows.Scan(&run.ID, &run.Goal, &createdAt); err != nil {
			return nil, fmt.Errorf("rewind/sqlite: scan run: %w", err)
		}
		run.CreatedAt = time.Unix(0, createdAt).UTC()
		runs = append(runs, run)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("rewind/sqlite: read runs: %w", err)
	}
	return runs, nil
}

// Close implements rewind.Store.
func (s *Store) Close() error {
	return s.db.Close()
}
