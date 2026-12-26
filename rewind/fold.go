package rewind

import (
	"encoding/json"
	"errors"
	"fmt"
	"time"
)

// Status is the derived state of a run.
type Status string

const (
	StatusRunning        Status = "running"
	StatusCompleted      Status = "completed"
	StatusFailed         Status = "failed"
	StatusNeedsAttention Status = "needs_attention"
)

// Terminal reports whether no further work will be done automatically.
func (s Status) Terminal() bool {
	return s == StatusCompleted || s == StatusFailed || s == StatusNeedsAttention
}

// PendingTool is the next tool call whose result has not been journaled yet.
type PendingTool struct {
	Call ToolCall
	// Requested is true when a tool_requested event exists for the call. The
	// tool may already have executed; resume must consult Tool.Idempotent.
	Requested      bool
	IdempotencyKey string
}

// State is a deterministic fold of a run's journal.
type State struct {
	RunID     string
	Goal      string
	System    string
	Model     string
	Provider  string
	Status    Status
	Final     string
	Error     string
	CreatedAt time.Time
	Messages  []Message
	Pending   *PendingTool
	LLMSteps  int
	ToolSteps int
	Usage     Usage
	Events    int
}

// Fold rebuilds the state of a run from its journal.
func Fold(runID string, events []Event) (State, error) {
	st := State{RunID: runID, Status: StatusRunning}
	if len(events) == 0 {
		return st, ErrRunNotFound
	}

	var open []ToolCall
	openIdx := 0
	requestedID := ""
	requestedKey := ""

	for i, ev := range events {
		if ev.Seq != int64(i+1) {
			return st, fmt.Errorf("rewind: journal gap: event %d has seq %d", i+1, ev.Seq)
		}
		if i == 0 && ev.Kind != KindRunCreated {
			return st, errors.New("rewind: run_created must be the first event")
		}
		if i > 0 && st.Status.Terminal() {
			return st, fmt.Errorf("rewind: event %q appears after terminal status %q", ev.Kind, st.Status)
		}
		st.Events = i + 1

		switch ev.Kind {
		case KindRunCreated:
			if i != 0 {
				return st, errors.New("rewind: run_created must be the first event")
			}
			var p RunCreated
			if err := json.Unmarshal(ev.Data, &p); err != nil {
				return st, fmt.Errorf("rewind: decode %s: %w", ev.Kind, err)
			}
			if p.Goal == "" {
				return st, errors.New("rewind: run_created has no goal")
			}
			st.Goal, st.System, st.Model, st.Provider = p.Goal, p.System, p.Model, p.Provider
			st.CreatedAt = ev.Time
			if p.System != "" {
				st.Messages = append(st.Messages, Message{Role: RoleSystem, Content: p.System})
			}
			st.Messages = append(st.Messages, Message{Role: RoleUser, Content: p.Goal})

		case KindLLMCompleted:
			if openIdx < len(open) {
				return st, errors.New("rewind: llm_completed while a tool call is still pending")
			}
			var p LLMCompleted
			if err := json.Unmarshal(ev.Data, &p); err != nil {
				return st, fmt.Errorf("rewind: decode %s: %w", ev.Kind, err)
			}
			if p.Message.Role == "" {
				p.Message.Role = RoleAssistant
			}
			if p.Message.Role != RoleAssistant {
				return st, fmt.Errorf("rewind: llm_completed message has role %q", p.Message.Role)
			}
			st.LLMSteps++
			st.Messages = append(st.Messages, p.Message)
			st.Usage.PromptTokens += p.Usage.PromptTokens
			st.Usage.CompletionTokens += p.Usage.CompletionTokens
			st.Usage.TotalTokens += p.Usage.TotalTokens
			open, openIdx = p.Message.ToolCalls, 0
			requestedID, requestedKey = "", ""

		case KindToolRequested:
			if openIdx >= len(open) {
				return st, errors.New("rewind: tool_requested without a pending tool call")
			}
			if requestedID != "" {
				return st, errors.New("rewind: tool_requested while another tool call is already requested")
			}
			var p ToolRequested
			if err := json.Unmarshal(ev.Data, &p); err != nil {
				return st, fmt.Errorf("rewind: decode %s: %w", ev.Kind, err)
			}
			if p.CallID != open[openIdx].ID {
				return st, fmt.Errorf("rewind: tool_requested for %q but pending call is %q", p.CallID, open[openIdx].ID)
			}
			requestedID, requestedKey = p.CallID, p.IdempotencyKey

		case KindToolCompleted:
			if openIdx >= len(open) {
				return st, errors.New("rewind: tool_completed without a pending tool call")
			}
			var p ToolCompleted
			if err := json.Unmarshal(ev.Data, &p); err != nil {
				return st, fmt.Errorf("rewind: decode %s: %w", ev.Kind, err)
			}
			if p.CallID != open[openIdx].ID {
				return st, fmt.Errorf("rewind: tool_completed for %q but pending call is %q", p.CallID, open[openIdx].ID)
			}
			content := p.Output
			if p.Error != "" {
				if content != "" {
					content += "\n"
				}
				content += "error: " + p.Error
			}
			st.Messages = append(st.Messages, Message{
				Role:       RoleTool,
				ToolCallID: p.CallID,
				Name:       p.Name,
				Content:    content,
			})
			st.ToolSteps++
			openIdx++
			requestedID, requestedKey = "", ""

		case KindRunCompleted:
			var p RunCompleted
			if err := json.Unmarshal(ev.Data, &p); err != nil {
				return st, fmt.Errorf("rewind: decode %s: %w", ev.Kind, err)
			}
			st.Status = StatusCompleted
			st.Final = p.Final

		case KindRunFailed:
			var p RunFailed
			if err := json.Unmarshal(ev.Data, &p); err != nil {
				return st, fmt.Errorf("rewind: decode %s: %w", ev.Kind, err)
			}
			st.Status = StatusFailed
			st.Error = p.Error

		case KindRunNeedsAttention:
			var p RunNeedsAttention
			if err := json.Unmarshal(ev.Data, &p); err != nil {
				return st, fmt.Errorf("rewind: decode %s: %w", ev.Kind, err)
			}
			st.Status = StatusNeedsAttention
			st.Error = p.Reason

		default:
			return st, fmt.Errorf("rewind: unknown event kind %q", ev.Kind)
		}
	}

	if st.Status == StatusRunning && openIdx < len(open) {
		key := requestedKey
		if key == "" {
			key = IdempotencyKey(runID, open[openIdx].ID)
		}
		st.Pending = &PendingTool{
			Call:           open[openIdx],
			Requested:      requestedID != "",
			IdempotencyKey: key,
		}
	}
	return st, nil
}
