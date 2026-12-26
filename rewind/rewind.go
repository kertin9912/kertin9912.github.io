// Package rewind implements a small, durable, replayable agent runtime.
//
// Rewind journals every agent step — the goal, each LLM response, and each
// tool request/result — into an append-only Store. The state of a run is a
// pure fold over that journal, which is what makes crash recovery and offline
// replay possible: a new process can pick up a run where the old one died.
//
// Rewind is intentionally small. It is a sequential agent loop with tools,
// not a workflow engine. See DESIGN.md for the durability semantics and the
// assumptions behind them.
package rewind

import (
	"context"
	"encoding/json"
)

// Version is the semantic version of the runtime. It is stamped into
// run_created events so a journal can be inspected later.
const Version = "0.1.0-dev"

// Role identifies who produced a Message.
type Role string

const (
	RoleSystem    Role = "system"
	RoleUser      Role = "user"
	RoleAssistant Role = "assistant"
	RoleTool      Role = "tool"
)

// ToolCall is a tool invocation requested by the model.
type ToolCall struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments,omitempty"`
}

// Message is one turn of the conversation that is sent to the provider.
type Message struct {
	Role       Role       `json:"role"`
	Content    string     `json:"content,omitempty"`
	ToolCalls  []ToolCall `json:"tool_calls,omitempty"`
	ToolCallID string     `json:"tool_call_id,omitempty"`
	Name       string     `json:"name,omitempty"`
}

// Usage is the token accounting reported by a provider.
type Usage struct {
	PromptTokens     int `json:"prompt_tokens,omitempty"`
	CompletionTokens int `json:"completion_tokens,omitempty"`
	TotalTokens      int `json:"total_tokens,omitempty"`
}

// ToolSpec describes a tool to the model.
type ToolSpec struct {
	Name        string          `json:"name"`
	Description string          `json:"description,omitempty"`
	Parameters  json.RawMessage `json:"parameters,omitempty"`
}

// Request is a single completion request.
type Request struct {
	Model    string
	Messages []Message
	Tools    []ToolSpec
}

// Response is a single completion response.
type Response struct {
	Message      Message
	FinishReason string
	Usage        Usage
}

// Provider is the model API Rewind talks to.
//
// Complete must be safe to call again with the same Request: a crash between
// the provider returning and the journal write makes the engine re-issue the
// call. That may spend tokens twice, but it has no external side effects.
type Provider interface {
	Name() string
	Complete(ctx context.Context, req Request) (Response, error)
}

// Tool is an action the agent can take.
//
// Execute receives a stable idempotency key derived from the run and the call
// ID. If a process dies after Execute ran but before its result was journaled,
// the engine re-issues the call with the same key. Tools that declare
// Idempotent() == true must return the same result for the same key without
// repeating the side effect.
//
// Tools that are not idempotent cannot be retried safely. If such a call was
// in flight when the process died, the runtime stops and marks the run
// needs_attention instead of guessing.
type Tool interface {
	Spec() ToolSpec
	Idempotent() bool
	Execute(ctx context.Context, call ToolCall, idempotencyKey string) (string, error)
}

// IdempotencyKey returns the stable key passed to Tool.Execute. It is also
// stored in the tool_requested event so that the key survives a crash.
func IdempotencyKey(runID, callID string) string {
	return runID + ":" + callID
}
