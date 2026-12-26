package rewind

import (
	"encoding/json"
	"time"
)

// EventKind names a journal entry. Journals are append-only and form a state
// machine; see Fold.
type EventKind string

const (
	// KindRunCreated opens a run. It is always the first event.
	KindRunCreated EventKind = "run_created"
	// KindLLMCompleted records one assistant turn, including tool calls.
	KindLLMCompleted EventKind = "llm_completed"
	// KindToolRequested records intent to execute a tool. It is written
	// before the tool runs.
	KindToolRequested EventKind = "tool_requested"
	// KindToolCompleted records the tool result, or the tool error.
	KindToolCompleted EventKind = "tool_completed"
	// KindRunCompleted closes a run with the model's final answer.
	KindRunCompleted EventKind = "run_completed"
	// KindRunFailed closes a run that exceeded its step budget.
	KindRunFailed EventKind = "run_failed"
	// KindRunNeedsAttention stops a run that cannot be resumed safely, such
	// as a non-idempotent tool call that may have run before a crash.
	KindRunNeedsAttention EventKind = "run_needs_attention"
)

// Event is one entry in a run's journal.
type Event struct {
	Seq  int64           `json:"seq"`
	Kind EventKind       `json:"kind"`
	Time time.Time       `json:"time"`
	Data json.RawMessage `json:"data"`
}

// RunCreated is the payload of KindRunCreated.
type RunCreated struct {
	Goal          string `json:"goal"`
	System        string `json:"system,omitempty"`
	Model         string `json:"model,omitempty"`
	Provider      string `json:"provider,omitempty"`
	RewindVersion string `json:"rewind_version,omitempty"`
}

// LLMCompleted is the payload of KindLLMCompleted.
type LLMCompleted struct {
	Message      Message `json:"message"`
	FinishReason string  `json:"finish_reason,omitempty"`
	Usage        Usage   `json:"usage,omitempty"`
	DurationMS   int64   `json:"duration_ms,omitempty"`
}

// ToolRequested is the payload of KindToolRequested.
type ToolRequested struct {
	CallID         string          `json:"call_id"`
	Name           string          `json:"name"`
	Arguments      json.RawMessage `json:"arguments,omitempty"`
	IdempotencyKey string          `json:"idempotency_key"`
}

// ToolCompleted is the payload of KindToolCompleted. Exactly one of Output
// and Error is expected; Error is fed back to the model as a failed tool
// result rather than aborting the run.
type ToolCompleted struct {
	CallID     string `json:"call_id"`
	Name       string `json:"name"`
	Output     string `json:"output,omitempty"`
	Error      string `json:"error,omitempty"`
	DurationMS int64  `json:"duration_ms,omitempty"`
}

// RunCompleted is the payload of KindRunCompleted.
type RunCompleted struct {
	Final string `json:"final"`
}

// RunFailed is the payload of KindRunFailed.
type RunFailed struct {
	Error string `json:"error"`
}

// RunNeedsAttention is the payload of KindRunNeedsAttention.
type RunNeedsAttention struct {
	Reason string `json:"reason"`
}
