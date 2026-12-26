package rewind_test

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"sync"
	"testing"

	"github.com/kertin9912/rewind"
	"github.com/kertin9912/rewind/provider/scripted"
	"github.com/kertin9912/rewind/store/sqlite"
)

func newTestStore(t *testing.T) *sqlite.Store {
	t.Helper()
	store, err := sqlite.Open(filepath.Join(t.TempDir(), "rewind.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })
	return store
}

// fakeTool records every execution so tests can assert on retries.
type fakeTool struct {
	name       string
	idempotent bool

	mu    sync.Mutex
	calls []string
	keys  []string
}

func (f *fakeTool) Spec() rewind.ToolSpec {
	return rewind.ToolSpec{
		Name:       f.name,
		Parameters: json.RawMessage(`{"type":"object","properties":{}}`),
	}
}

func (f *fakeTool) Idempotent() bool { return f.idempotent }

func (f *fakeTool) Execute(_ context.Context, call rewind.ToolCall, key string) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.calls = append(f.calls, call.ID)
	f.keys = append(f.keys, key)
	return "ok:" + string(call.Arguments), nil
}

func (f *fakeTool) count() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return len(f.calls)
}

func toolCallResponse(id, name, args string) rewind.Response {
	return rewind.Response{
		Message: rewind.Message{
			Role: rewind.RoleAssistant,
			ToolCalls: []rewind.ToolCall{{
				ID:        id,
				Name:      name,
				Arguments: json.RawMessage(args),
			}},
		},
		FinishReason: "tool_calls",
	}
}

func finalResponse(text string) rewind.Response {
	return rewind.Response{
		Message:      rewind.Message{Role: rewind.RoleAssistant, Content: text},
		FinishReason: "stop",
	}
}

// failOnceStore fails one append of a given kind, simulating a process that
// died at that exact point in the protocol.
type failOnceStore struct {
	rewind.Store
	failKind rewind.EventKind
	failed   bool
}

var errInjectedCrash = errors.New("test: injected crash")

func (s *failOnceStore) Append(ctx context.Context, runID string, kind rewind.EventKind, payload any) (rewind.Event, error) {
	if !s.failed && kind == s.failKind {
		s.failed = true
		return rewind.Event{}, errInjectedCrash
	}
	return s.Store.Append(ctx, runID, kind, payload)
}

func TestRunRecordsToolCallSteps(t *testing.T) {
	store := newTestStore(t)
	tool := &fakeTool{name: "echo", idempotent: true}
	provider := scripted.New(
		toolCallResponse("call_1", "echo", `{"text":"hi"}`),
		finalResponse("all done"),
	)
	engine := &rewind.Engine{
		Store:    store,
		Provider: provider,
		Tools:    rewind.NewRegistry(tool),
		NewRunID: func() string { return "run_fixed" },
	}

	res, err := engine.Run(context.Background(), "say hi", rewind.RunOptions{Model: "scripted-test", System: "be brief"})
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if res.RunID != "run_fixed" {
		t.Fatalf("run id = %q", res.RunID)
	}
	st := res.State
	if st.Status != rewind.StatusCompleted || st.Final != "all done" {
		t.Fatalf("unexpected terminal state: %+v", st)
	}
	if st.LLMSteps != 2 || st.ToolSteps != 1 {
		t.Fatalf("steps = %d LLM, %d tools; want 2, 1", st.LLMSteps, st.ToolSteps)
	}
	if st.System != "be brief" || st.Model != "scripted-test" || st.Goal != "say hi" {
		t.Fatalf("run metadata not restored from journal: %+v", st)
	}
	if len(tool.calls) != 1 || tool.keys[0] != rewind.IdempotencyKey("run_fixed", "call_1") {
		t.Fatalf("tool calls = %v, keys = %v", tool.calls, tool.keys)
	}

	events, err := store.Events(context.Background(), res.RunID)
	if err != nil {
		t.Fatalf("Events: %v", err)
	}
	want := []rewind.EventKind{
		rewind.KindRunCreated,
		rewind.KindLLMCompleted,
		rewind.KindToolRequested,
		rewind.KindToolCompleted,
		rewind.KindLLMCompleted,
		rewind.KindRunCompleted,
	}
	if len(events) != len(want) {
		t.Fatalf("got %d events, want %d", len(events), len(want))
	}
	for i, kind := range want {
		if events[i].Kind != kind {
			t.Fatalf("event %d = %q, want %q", i+1, events[i].Kind, kind)
		}
	}
}

func TestResumeAfterCrashReExecutesIdempotentToolWithSameKey(t *testing.T) {
	store := newTestStore(t)
	tool := &fakeTool{name: "send_email", idempotent: true}
	provider := scripted.New(
		toolCallResponse("call_1", "send_email", `{"to":"a@example.com"}`),
		finalResponse("all done"),
	)
	tools := rewind.NewRegistry(tool)

	first := &rewind.Engine{
		Store:    &failOnceStore{Store: store, failKind: rewind.KindToolCompleted},
		Provider: provider,
		Tools:    tools,
		NewRunID: func() string { return "run_crash" },
	}
	res, err := first.Run(context.Background(), "send it", rewind.RunOptions{Model: "scripted-test"})
	if !errors.Is(err, errInjectedCrash) {
		t.Fatalf("first Run error = %v, want injected crash", err)
	}
	if res.State.Status != rewind.StatusRunning {
		t.Fatalf("after crash status = %q, want running", res.State.Status)
	}
	if res.State.Pending == nil || !res.State.Pending.Requested {
		t.Fatalf("after crash pending = %+v, want a requested tool call", res.State.Pending)
	}
	if tool.count() != 1 {
		t.Fatalf("tool executions after crash = %d, want 1", tool.count())
	}

	// A fresh Engine models a new process reading the same journal.
	second := &rewind.Engine{Store: store, Provider: provider, Tools: tools}
	res, err = second.Resume(context.Background(), res.RunID)
	if err != nil {
		t.Fatalf("Resume: %v", err)
	}
	if res.State.Status != rewind.StatusCompleted || res.State.Final != "all done" {
		t.Fatalf("unexpected resumed state: %+v", res.State)
	}
	if tool.count() != 2 {
		t.Fatalf("tool executions after resume = %d, want 2 (one retry)", tool.count())
	}
	if tool.keys[0] != tool.keys[1] {
		t.Fatalf("idempotency keys differ across resume: %q vs %q", tool.keys[0], tool.keys[1])
	}
	if res.State.Events != 6 {
		t.Fatalf("events = %d, want 6", res.State.Events)
	}
}

type flakyProvider struct {
	inner rewind.Provider
	fails int
}

func (p *flakyProvider) Name() string { return p.inner.Name() }

func (p *flakyProvider) Complete(ctx context.Context, req rewind.Request) (rewind.Response, error) {
	if p.fails > 0 {
		p.fails--
		return rewind.Response{}, errors.New("network down")
	}
	return p.inner.Complete(ctx, req)
}

func TestResumeRetriesTurnAfterProviderError(t *testing.T) {
	store := newTestStore(t)
	provider := scripted.New(finalResponse("recovered"))
	engine := &rewind.Engine{
		Store:    store,
		Provider: &flakyProvider{inner: provider, fails: 1},
		NewRunID: func() string { return "run_retry" },
	}

	res, err := engine.Run(context.Background(), "hello", rewind.RunOptions{Model: "scripted-test"})
	if err == nil {
		t.Fatal("Run succeeded despite provider failure")
	}
	if res.RunID != "run_retry" {
		t.Fatalf("run id = %q, want run_retry", res.RunID)
	}

	events, err := store.Events(context.Background(), res.RunID)
	if err != nil {
		t.Fatalf("Events: %v", err)
	}
	if len(events) != 1 || events[0].Kind != rewind.KindRunCreated {
		t.Fatalf("journal should only contain run_created after a provider failure, got %v", events)
	}

	resumed, err := engine.Resume(context.Background(), res.RunID)
	if err != nil {
		t.Fatalf("Resume: %v", err)
	}
	if resumed.State.Status != rewind.StatusCompleted || resumed.State.Final != "recovered" {
		t.Fatalf("unexpected resumed state: %+v", resumed.State)
	}
	if resumed.State.LLMSteps != 1 {
		t.Fatalf("LLM steps = %d, want 1", resumed.State.LLMSteps)
	}
}

func TestInFlightNonIdempotentToolNeedsAttention(t *testing.T) {
	store := newTestStore(t)
	tool := &fakeTool{name: "charge_card", idempotent: false}
	provider := scripted.New(
		toolCallResponse("call_charge", "charge_card", `{"amount":100}`),
		finalResponse("never reached"),
	)
	tools := rewind.NewRegistry(tool)

	first := &rewind.Engine{
		Store:    &failOnceStore{Store: store, failKind: rewind.KindToolCompleted},
		Provider: provider,
		Tools:    tools,
		NewRunID: func() string { return "run_unsafe" },
	}
	res, err := first.Run(context.Background(), "charge it", rewind.RunOptions{Model: "scripted-test"})
	if !errors.Is(err, errInjectedCrash) {
		t.Fatalf("first Run error = %v, want injected crash", err)
	}
	if tool.count() != 1 {
		t.Fatalf("tool executions after crash = %d, want 1", tool.count())
	}

	second := &rewind.Engine{Store: store, Provider: provider, Tools: tools}
	res, err = second.Resume(context.Background(), res.RunID)
	if err != nil {
		t.Fatalf("Resume: %v", err)
	}
	if res.State.Status != rewind.StatusNeedsAttention {
		t.Fatalf("status = %q, want needs_attention", res.State.Status)
	}
	if res.State.Error == "" {
		t.Fatal("needs_attention state should explain why")
	}
	if tool.count() != 1 {
		t.Fatalf("non-idempotent tool was re-executed: %d executions", tool.count())
	}
}

func TestMaxStepsFailsRun(t *testing.T) {
	store := newTestStore(t)
	tool := &fakeTool{name: "echo", idempotent: true}
	provider := scripted.New(
		toolCallResponse("call_1", "echo", `{}`),
		toolCallResponse("call_2", "echo", `{}`),
		toolCallResponse("call_3", "echo", `{}`),
	)
	engine := &rewind.Engine{
		Store:    store,
		Provider: provider,
		Tools:    rewind.NewRegistry(tool),
		MaxSteps: 1,
	}

	res, err := engine.Run(context.Background(), "loop forever", rewind.RunOptions{})
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if res.State.Status != rewind.StatusFailed {
		t.Fatalf("status = %q, want failed", res.State.Status)
	}
	if res.State.LLMSteps != 1 {
		t.Fatalf("LLM steps = %d, want 1", res.State.LLMSteps)
	}
}
