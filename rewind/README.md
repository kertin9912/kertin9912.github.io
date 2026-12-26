# Rewind

**A durable, replayable agent runtime in Go.**

Agents are moving from chat boxes to long-running work: editing repos, triaging
issues, chasing leads. The expensive failures in that world are not "the model
said something wrong" — they are "the process died at step 17 with an email
half-sent and a run you cannot inspect".

Rewind makes agent runs **journaled, resumable, and replayable**:

- every LLM turn and tool request/result is appended to SQLite before it matters;
- a crashed process can be replaced by a fresh `Engine` and resumed from the same journal;
- side-effecting tools get a stable idempotency key, so an in-flight call is retried safely when the tool is idempotent, and stopped as `needs_attention` when it is not;
- the whole run can be rebuilt offline from the journal for debugging.

> **Status: early skeleton (`v0.1.0-dev`).** The journal, SQLite store,
> resume/idempotency logic, OpenAI-compatible provider, CLI, and tests are in
> place. Streaming, approvals, and counterfactual replay are next — see
> [Roadmap](#roadmap).

## Try it — no API key needed

Requires Go 1.26+.

```bash
cd rewind
go run ./cmd/rewind demo
```

The demo runs a scripted agent that "sends an email", crashes the store before
the tool result is journaled, then resumes in a fresh `Engine`. The outbox
receives exactly one email.

```text
Rewind offline demo — no network, no API key
------------------------------------------------
run:        run_58734ab6cc6a1988
journal:    6 events (2 LLM turns, 1 tool call)
outbox:     1 email delivered, 1 duplicate attempt deduplicated

The tool ran, then the journal write failed — the process is gone.
A fresh Engine resumed from SQLite, re-issued the pending call with the
same idempotency key, and the outbox deduplicated it.

final: Done. The email was delivered once; Rewind resumed after the simulated crash without repeating the side effect.
```

### With a real model

Rewind speaks the OpenAI-compatible `/chat/completions` protocol. Point it at
OpenAI, a proxy, or a local server:

```bash
export REWIND_MODEL=gpt-4.1-mini          # or --model
export OPENAI_API_KEY=sk-...              # or REWIND_API_KEY
# export REWIND_BASE_URL=http://localhost:11434/v1   # optional, local endpoint

go run ./cmd/rewind run "What time is it in Shanghai?"
go run ./cmd/rewind runs
go run ./cmd/rewind trace <run-id>
go run ./cmd/rewind replay <run-id>
go run ./cmd/rewind resume <run-id>
```

The CLI registers one demo tool, `get_time`. Embed the library to register
real tools.

## How it works

```
               ┌──────────────────────────────────────────────┐
               │                 Engine.Drive                 │
               │      (every iteration re-folds the journal)   │
               └───────────────────────┬──────────────────────┘
                                       │
                       ┌───────────────┴───────────────┐
                       ▼                               ▼
                pending tool call?               no pending tool
                       │                               │
          tool_requested → Execute →        Provider.Complete →
          tool_completed                    llm_completed
                       │                               │
                       └──────────────▼────────────────┘
                              next fold, next step
                                       │
                     run_completed | run_failed | run_needs_attention

                   append-only journal · SQLite · single binary
```

The journal is the source of truth. `State` is a pure fold (`rewind.Fold`) over
the event list; resuming means folding again and continuing from the first
unresolved step. Events and payloads are defined in [event.go](event.go).

The crash windows that matter:

| Crash point | Journal ends with | What resume does |
|---|---|---|
| before an LLM result is recorded | `run_created` / `tool_completed` | re-issues the LLM turn (at worst, tokens are spent twice) |
| after `tool_requested`, before or after the tool ran | `tool_requested` with no `tool_completed` | idempotent tool → re-execute with the same key; non-idempotent → `needs_attention`, never guess |
| after the tool result is recorded | `tool_completed` | continues to the next LLM turn |
| after the run finished | `run_completed` | no-op |

The short version of the contract: **at-least-once tool execution plus a
stable idempotency key**. Rewind does not pretend non-idempotent side effects
are exactly-once. Read [DESIGN.md](DESIGN.md) for the full state machine,
invariants, and failure matrix.

## Use it as a library

```go
store, err := sqlite.Open("rewind.db")
if err != nil {
    return err
}
defer store.Close()

engine := &rewind.Engine{
    Store:    store,
    Provider: openai.New(openai.Config{APIKey: os.Getenv("OPENAI_API_KEY")}),
    Tools:    rewind.NewRegistry(myEmailTool{}),
}

res, err := engine.Run(ctx, "Send Ada the weekly report.", rewind.RunOptions{
    Model:  "gpt-4.1-mini",
    System: "You are a careful operations assistant.",
})
// ... the process dies. In a new process:
res, err = engine.Resume(ctx, res.RunID)
```

A tool is just three methods:

```go
type Tool interface {
    Spec() ToolSpec
    Idempotent() bool
    Execute(ctx context.Context, call ToolCall, idempotencyKey string) (string, error)
}
```

If `Idempotent()` is true, `Execute` must return the same result for the same
key without repeating the side effect — a unique key in your own database, or
your email/ payment provider's idempotency key. Look at
[internal/demo/demo.go](internal/demo/demo.go) for a tiny outbox that does this.

## Package layout

```text
cmd/rewind/              CLI entry point
internal/cli/            commands, trace rendering
internal/demo/           offline crash-and-resume showcase
store/sqlite/            SQLite journal (modernc.org/sqlite, pure Go)
provider/openai/         OpenAI-compatible /chat/completions provider
provider/scripted/       deterministic provider for tests and demos
rewind.go event.go       core types, events, payloads
fold.go                  State = Fold(events)
engine.go                Drive / Run / Resume
store.go tool.go         Store & Tool contracts, Registry
```

## Roadmap

Working today:

- [x] append-only journal, SQLite store, pure fold, sequence validation
- [x] crash-safe resume, idempotency keys, `needs_attention` for unsafe retries
- [x] OpenAI-compatible provider (non-streaming), scripted provider
- [x] CLI: `run`, `resume`, `trace`, `replay`, `runs`, `demo`
- [x] tests: crash injection, retry semantics, store persistence, provider mapping

Next:

- [ ] SSE streaming with accumulated tool-call deltas
- [ ] approvals: pause a run, `rewind approve <run> <call>`, then resume
- [ ] counterfactual replay: `fork` a finished run with a new system prompt or model
- [ ] lease/heartbeat so two workers cannot drive the same run
- [ ] tool timeouts, JSON Schema validation, panic recovery
- [ ] journal compaction and secret/PII redaction

Non-goals: workflow DAGs, a hosted service, multi-tenant scheduling, or being
another LLM gateway.

## Part of the portfolio

Rewind lives in the `rewind/` directory of
[kertin9912.github.io](https://github.com/kertin9912/kertin9912.github.io) and
has a project page at
[kertin9912.github.io/rewind](https://kertin9912.github.io/rewind).

Other builds by the same author: Zeact (React performance primitives), Rivo
(AI agent engineering lab), Safeguard (browser security extension).
