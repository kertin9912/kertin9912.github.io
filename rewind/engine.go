package rewind

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
)

// DefaultMaxSteps bounds the number of LLM turns in a run when
// Engine.MaxSteps is zero.
const DefaultMaxSteps = 32

// Engine drives runs. It is cheap to create; make one per process.
//
// One run must have at most one active driver at a time. Rewind does not
// implement leases or fencing, so callers that run multiple processes
// against the same journal must coordinate that themselves.
type Engine struct {
	Store    Store
	Provider Provider
	Tools    *Registry
	// MaxSteps bounds the number of LLM turns in the whole run. Zero means
	// DefaultMaxSteps.
	MaxSteps int
	// NewRunID overrides run ID generation (used by tests).
	NewRunID func() string
}

// RunOptions configures a new run. Model and System are persisted in the
// run_created event, so a resume does not depend on the original flags.
type RunOptions struct {
	Model  string
	System string
}

// Result is returned by Run and Resume. The State reflects the journal at the
// moment the call returned, including when an error is returned.
type Result struct {
	RunID string
	State State
}

func (e *Engine) newRunID() string {
	if e.NewRunID != nil {
		return e.NewRunID()
	}
	var b [8]byte
	if _, err := rand.Read(b[:]); err != nil {
		return fmt.Sprintf("run_%d", time.Now().UnixNano())
	}
	return "run_" + hex.EncodeToString(b[:])
}

func (e *Engine) validate() error {
	if e.Store == nil {
		return errors.New("rewind: Engine.Store is nil")
	}
	if e.Provider == nil {
		return errors.New("rewind: Engine.Provider is nil")
	}
	return nil
}

// Run starts a new run and drives it until it reaches a terminal state or an
// error occurs. Provider errors are returned without closing the run, so the
// same run ID can be passed to Resume later.
func (e *Engine) Run(ctx context.Context, goal string, opts RunOptions) (Result, error) {
	if err := e.validate(); err != nil {
		return Result{}, err
	}
	if strings.TrimSpace(goal) == "" {
		return Result{}, errors.New("rewind: goal is empty")
	}

	runID := e.newRunID()
	created := RunCreated{
		Goal:          goal,
		System:        opts.System,
		Model:         opts.Model,
		Provider:      e.Provider.Name(),
		RewindVersion: Version,
	}
	if _, err := e.Store.Append(ctx, runID, KindRunCreated, created); err != nil {
		return Result{RunID: runID}, fmt.Errorf("rewind: create run: %w", err)
	}
	res, err := e.Resume(ctx, runID)
	return res, err
}

// Resume rebuilds a run from its journal and continues from the first step
// that has no recorded result.
func (e *Engine) Resume(ctx context.Context, runID string) (Result, error) {
	if err := e.validate(); err != nil {
		return Result{}, err
	}
	st, err := e.Drive(ctx, runID)
	if err != nil {
		// Report the state of the journal as it stands now, not the snapshot
		// taken before the failing step.
		if refreshed, _, inspectErr := e.Inspect(context.Background(), runID); inspectErr == nil {
			st = refreshed
		}
	}
	return Result{RunID: runID, State: st}, err
}

// Inspect loads and folds a run's journal without executing anything.
func (e *Engine) Inspect(ctx context.Context, runID string) (State, []Event, error) {
	if e.Store == nil {
		return State{RunID: runID}, nil, errors.New("rewind: Engine.Store is nil")
	}
	events, err := e.Store.Events(ctx, runID)
	if err != nil {
		return State{RunID: runID}, nil, err
	}
	st, err := Fold(runID, events)
	return st, events, err
}

// Drive advances a run from its journal until it is terminal, needs
// attention, or an error interrupts it.
//
// Drive is idempotent with respect to completed steps: every iteration
// re-folds the journal and acts only on the first unresolved step.
func (e *Engine) Drive(ctx context.Context, runID string) (State, error) {
	maxSteps := e.MaxSteps
	if maxSteps <= 0 {
		maxSteps = DefaultMaxSteps
	}

	for {
		if err := ctx.Err(); err != nil {
			return State{RunID: runID}, err
		}

		events, err := e.Store.Events(ctx, runID)
		if err != nil {
			return State{RunID: runID}, err
		}
		st, err := Fold(runID, events)
		if err != nil {
			return st, err
		}
		if st.Status.Terminal() {
			return st, nil
		}

		if st.Pending != nil {
			st, err = e.driveTool(ctx, st)
			if err != nil {
				return st, err
			}
			continue
		}

		if st.LLMSteps >= maxSteps {
			reason := fmt.Sprintf("max steps exceeded (%d LLM turns)", maxSteps)
			if _, err := e.Store.Append(ctx, runID, KindRunFailed, RunFailed{Error: reason}); err != nil {
				return st, err
			}
			continue
		}

		req := Request{
			Model:    st.Model,
			Messages: append([]Message(nil), st.Messages...),
		}
		if e.Tools != nil {
			req.Tools = e.Tools.Specs()
		}

		started := time.Now()
		resp, err := e.Provider.Complete(ctx, req)
		if err != nil {
			// Leave the run open. A later Resume re-issues this LLM turn.
			return st, fmt.Errorf("rewind: %s turn %d: %w", e.Provider.Name(), st.LLMSteps+1, err)
		}

		msg := resp.Message
		if msg.Role == "" {
			msg.Role = RoleAssistant
		}
		// Normalise missing tool call IDs so idempotency keys stay
		// deterministic even when a provider omits them.
		for i := range msg.ToolCalls {
			if msg.ToolCalls[i].ID == "" {
				msg.ToolCalls[i].ID = fmt.Sprintf("call_%d_%d", st.LLMSteps+1, i+1)
			}
		}

		completed := LLMCompleted{
			Message:      msg,
			FinishReason: resp.FinishReason,
			Usage:        resp.Usage,
			DurationMS:   time.Since(started).Milliseconds(),
		}
		if _, err := e.Store.Append(ctx, runID, KindLLMCompleted, completed); err != nil {
			return st, err
		}
		if len(msg.ToolCalls) == 0 {
			if _, err := e.Store.Append(ctx, runID, KindRunCompleted, RunCompleted{Final: msg.Content}); err != nil {
				return st, err
			}
		}
	}
}

// driveTool resolves the single pending tool call. It assumes st.Pending is
// non-nil and st is not terminal.
func (e *Engine) driveTool(ctx context.Context, st State) (State, error) {
	runID := st.RunID
	pending := st.Pending

	var tool Tool
	if e.Tools != nil {
		tool, _ = e.Tools.Get(pending.Call.Name)
	}

	if pending.Requested {
		// A previous process wrote tool_requested. It may have executed the
		// tool before dying, so only an idempotent tool may be retried.
		if tool == nil {
			return e.needsAttention(ctx, st, fmt.Sprintf("tool %q is not registered and its in-flight result is unknown", pending.Call.Name))
		}
		if !tool.Idempotent() {
			return e.needsAttention(ctx, st, fmt.Sprintf(
				"tool call %s (%s) was in flight when the run stopped and the tool is not idempotent", pending.Call.ID, pending.Call.Name))
		}
	} else {
		if tool == nil {
			return e.needsAttention(ctx, st, fmt.Sprintf("tool %q requested by the model is not registered", pending.Call.Name))
		}
		requested := ToolRequested{
			CallID:         pending.Call.ID,
			Name:           pending.Call.Name,
			Arguments:      pending.Call.Arguments,
			IdempotencyKey: pending.IdempotencyKey,
		}
		if _, err := e.Store.Append(ctx, runID, KindToolRequested, requested); err != nil {
			return st, err
		}
	}

	started := time.Now()
	output, execErr := tool.Execute(ctx, pending.Call, pending.IdempotencyKey)
	if ctx.Err() != nil {
		// The call stays Requested in the journal; the next process decides
		// whether re-execution is safe.
		return st, ctx.Err()
	}

	completed := ToolCompleted{
		CallID:     pending.Call.ID,
		Name:       pending.Call.Name,
		Output:     output,
		DurationMS: time.Since(started).Milliseconds(),
	}
	if execErr != nil {
		completed.Error = execErr.Error()
	}
	if _, err := e.Store.Append(ctx, runID, KindToolCompleted, completed); err != nil {
		return st, err
	}
	return st, nil
}

func (e *Engine) needsAttention(ctx context.Context, st State, reason string) (State, error) {
	if _, err := e.Store.Append(ctx, st.RunID, KindRunNeedsAttention, RunNeedsAttention{Reason: reason}); err != nil {
		return st, err
	}
	return st, nil
}
