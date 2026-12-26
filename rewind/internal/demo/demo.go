// Package demo implements the offline, scripted crash-and-resume showcase
// behind `rewind demo`. It needs no network access and no API key.
package demo

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/kertin9912/rewind"
	"github.com/kertin9912/rewind/provider/scripted"
	"github.com/kertin9912/rewind/store/sqlite"
)

var errSimulatedCrash = errors.New("demo: simulated process crash")

// Summary describes what the demo did.
type Summary struct {
	RunID             string
	Events            int
	LLMSteps          int
	ToolSteps         int
	EmailsDelivered   int
	DuplicateAttempts int
	Final             string
}

// Run executes the scripted scenario in a temporary SQLite database:
//
//  1. A scripted model asks to call send_email.
//  2. The tool runs, then the store "crashes" before the tool result is journaled.
//  3. A fresh Engine resumes from the same journal. The pending call is
//     re-issued with the same idempotency key and the outbox deduplicates it.
//  4. The run completes with exactly one delivery.
func Run(ctx context.Context) (Summary, error) {
	dir, err := os.MkdirTemp("", "rewind-demo-*")
	if err != nil {
		return Summary{}, err
	}
	defer os.RemoveAll(dir)

	store, err := sqlite.Open(filepath.Join(dir, "rewind.db"))
	if err != nil {
		return Summary{}, err
	}
	defer store.Close()

	outbox := newOutbox()
	tools := rewind.NewRegistry(&emailTool{outbox: outbox})
	provider := scripted.New(
		rewind.Response{
			Message: rewind.Message{
				Role: rewind.RoleAssistant,
				ToolCalls: []rewind.ToolCall{{
					ID:        "call_email_1",
					Name:      "send_email",
					Arguments: json.RawMessage(`{"to":"ada@example.com","subject":"Rewind demo","body":"Sent once, even across a crash."}`),
				}},
			},
			FinishReason: "tool_calls",
		},
		rewind.Response{
			Message: rewind.Message{
				Role:    rewind.RoleAssistant,
				Content: "Done. The email was delivered once; Rewind resumed after the simulated crash without repeating the side effect.",
			},
			FinishReason: "stop",
		},
	)

	// First "process": fail the journal write that would have recorded the
	// tool result, right after the tool executed.
	crashed := &crashStore{Store: store, failOn: rewind.KindToolCompleted}
	first := &rewind.Engine{Store: crashed, Provider: provider, Tools: tools}
	res, err := first.Run(ctx, "Send Ada a one-line email saying Rewind resumed safely.", rewind.RunOptions{Model: "scripted-demo"})
	if err == nil {
		return Summary{}, errors.New("demo: expected the simulated crash, but the run finished")
	}
	if !errors.Is(err, errSimulatedCrash) {
		return Summary{}, err
	}
	if res.RunID == "" {
		return Summary{}, errors.New("demo: run was not created")
	}

	// Second "process": a fresh Engine reading the same journal.
	second := &rewind.Engine{Store: store, Provider: provider, Tools: tools}
	res, err = second.Resume(ctx, res.RunID)
	if err != nil {
		return Summary{}, err
	}
	if res.State.Status != rewind.StatusCompleted {
		return Summary{}, fmt.Errorf("demo: run ended with status %q: %s", res.State.Status, res.State.Error)
	}

	return Summary{
		RunID:             res.RunID,
		Events:            res.State.Events,
		LLMSteps:          res.State.LLMSteps,
		ToolSteps:         res.State.ToolSteps,
		EmailsDelivered:   outbox.delivered,
		DuplicateAttempts: outbox.duplicates,
		Final:             res.State.Final,
	}, nil
}

// crashStore wraps a Store and fails one specific append, simulating a
// process dying between a side effect and its journal write.
type crashStore struct {
	rewind.Store
	failOn rewind.EventKind
	failed bool
}

func (s *crashStore) Append(ctx context.Context, runID string, kind rewind.EventKind, payload any) (rewind.Event, error) {
	if !s.failed && kind == s.failOn {
		s.failed = true
		return rewind.Event{}, errSimulatedCrash
	}
	return s.Store.Append(ctx, runID, kind, payload)
}

// outbox is a tiny idempotent side-effect ledger, the way a real tool would
// use its own database uniqueness constraint or a provider idempotency key.
type outbox struct {
	mu         sync.Mutex
	sent       map[string]string // idempotency key -> email id
	delivered  int
	duplicates int
}

func newOutbox() *outbox {
	return &outbox{sent: make(map[string]string)}
}

func (o *outbox) send(idempotencyKey string) (id string, deduped bool) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if id, ok := o.sent[idempotencyKey]; ok {
		o.duplicates++
		return id, true
	}
	id = fmt.Sprintf("email_%d", len(o.sent)+1)
	o.sent[idempotencyKey] = id
	o.delivered++
	return id, false
}

type emailTool struct {
	outbox *outbox
}

func (*emailTool) Spec() rewind.ToolSpec {
	return rewind.ToolSpec{
		Name:        "send_email",
		Description: "Send an email. This demo tool writes to a local outbox instead of the network.",
		Parameters: json.RawMessage(`{
			"type": "object",
			"properties": {
				"to": {"type": "string"},
				"subject": {"type": "string"},
				"body": {"type": "string"}
			},
			"required": ["to", "subject", "body"]
		}`),
	}
}

func (*emailTool) Idempotent() bool { return true }

func (t *emailTool) Execute(_ context.Context, call rewind.ToolCall, idempotencyKey string) (string, error) {
	var args struct {
		To      string `json:"to"`
		Subject string `json:"subject"`
		Body    string `json:"body"`
	}
	if err := json.Unmarshal(call.Arguments, &args); err != nil {
		return "", fmt.Errorf("send_email: invalid arguments: %w", err)
	}
	if strings.TrimSpace(args.To) == "" {
		return "", errors.New("send_email: recipient is required")
	}
	id, deduped := t.outbox.send(idempotencyKey)
	if deduped {
		return fmt.Sprintf("delivered id=%s (deduplicated by idempotency key)", id), nil
	}
	return fmt.Sprintf("delivered id=%s", id), nil
}
