# Rewind — Technical Design

**Status:** `v0.1.0-dev` (early skeleton). This document records the
invariants the code is built around. If the code, the tests, and this document
disagree, that is a bug — open an issue.

## 1. Problem

An agent run is a long-lived, non-deterministic process with real side effects.
The failure modes that hurt in production are mundane:

- the process is restarted, OOM-killed, or deployed mid-run;
- a provider call times out after the model already answered;
- a tool ran, but the result never reached durable storage;
- the same run is accidentally driven by two workers;
- a prompt change made behaviour worse, and there is no way to reproduce the
  old behaviour without paying for the whole run again.

Rewind's thesis: **treat an agent run as an append-only journal of small,
durable facts, and derive everything else from that journal.**

### Goals

- A Go library that can be embedded in any process, with a CLI on top.
- One SQLite file, one static binary, no daemon, no external queue.
- Every completed step is durable before the next step starts.
- Resume after a crash from the first unresolved step.
- Never guess about a side effect: retry only when it is safe.
- Inspect and replay a run without calling a provider or a tool.

### Non-goals (v0.1)

- A general workflow engine (DAGs, parallel branches, timers).
- A distributed scheduler or multi-tenant service.
- An LLM gateway, router, or prompt-management system.
- Exactly-once delivery for arbitrary side effects. (See §5.)

## 2. Lifecycle

```
run_created
    │
    ▼
 Provider.Complete ──▶ llm_completed ──── no tool calls ────▶ run_completed
                              │
                              └── tool calls, in order:
                                      tool_requested ──▶ Tool.Execute ──▶ tool_completed
                                                                              │
                                                                              ▼
                                                                     next LLM turn

budget exceeded ───────────────────────────────────────────────────▶ run_failed
unknown tool / unsafe in-flight call ──────────────────────────────▶ run_needs_attention
```

Derived statuses (`rewind.Status`):

| Status | Meaning |
|---|---|
| `running` | No terminal event yet. May be resumable or have a pending tool call. |
| `completed` | `run_completed` was journaled; `State.Final` holds the answer. |
| `failed` | `run_failed` was journaled (in v0.1: step budget exceeded). |
| `needs_attention` | `run_needs_attention` was journaled; a human must decide. |

### Journal invariants

1. `run_created` is the first event and appears exactly once.
2. `seq` is contiguous, starting at 1, assigned by the store inside the append
   transaction.
3. One LLM turn is in flight at a time. A new `llm_completed` cannot appear
   until every tool call of the previous assistant message has a
   `tool_completed`.
4. Tool calls are executed strictly in the order they appear in the assistant
   message; each has exactly one `tool_requested` followed by exactly one
   `tool_completed` with a matching call ID.
5. A terminal event is the last event in the journal.
6. Unknown event kinds or malformed payloads fail the fold loudly; they never
   get silently skipped.

`rewind.Fold(runID, events)` enforces these rules and is the only place that
knows how to turn events into `State`. Adding a new event kind means updating
`Fold`, the payload structs in [event.go](event.go), and the tests.

## 3. Journal model

An event is `{seq, kind, time, data}` where `data` is JSON. Events are never
updated or deleted in v0.1.

| Kind | Payload | Written when |
|---|---|---|
| `run_created` | goal, system, model, provider, runtime version | a run starts |
| `llm_completed` | assistant message (content, tool calls), finish reason, usage, duration | a provider call returned |
| `tool_requested` | call ID, tool name, arguments, idempotency key | **before** executing a tool |
| `tool_completed` | call ID, tool name, output or error, duration | after the tool returned or failed |
| `run_completed` | final answer | the model answered without tool calls |
| `run_failed` | reason | step budget exhausted |
| `run_needs_attention` | reason | retry is unsafe, or a requested tool is not registered |

Example `tool_requested` payload:

```json
{
  "call_id": "call_email_1",
  "name": "send_email",
  "arguments": {"to": "ada@example.com", "subject": "Rewind demo"},
  "idempotency_key": "run_58734ab6cc6a1988:call_email_1"
}
```

Why an event log instead of mutable `runs` / `messages` tables?

- the state at any point is reproducible: replay the prefix of the journal;
- resuming is the same code path as starting: fold, then continue;
- the journal doubles as an audit trail and a debugging transcript;
- crash consistency is one local transaction (append one row), not a
  multi-table update that can half-apply.

`State.Messages` is rebuilt by the fold in the exact order the provider saw
it: system (optional), user goal, assistant turns, and a `tool` message per
completed call. A pending tool call is not yet part of `Messages`.

## 4. Storage

SQLite via [`modernc.org/sqlite`](https://pkg.go.dev/modernc.org/sqlite)
(pure Go, no CGO, so `CGO_ENABLED=0` works).

```sql
CREATE TABLE runs (
  id         TEXT PRIMARY KEY,
  goal       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE events (
  run_id TEXT NOT NULL REFERENCES runs(id),
  seq    INTEGER NOT NULL,
  kind   TEXT NOT NULL,
  at     INTEGER NOT NULL,
  data   BLOB NOT NULL,
  PRIMARY KEY (run_id, seq)
);
```

`Store.Append` runs in one transaction: insert the run row for
`run_created` (or verify the run exists), compute
`COALESCE(MAX(seq), 0) + 1`, insert the event, commit. WAL, a busy timeout, and
foreign keys are enabled in the DSN. The driver uses a single connection in
this version, which keeps a single process's appends ordered; it is not a
concurrency claim.

The `Store` interface ([store.go](store.go)) keeps backends swappable. A
Postgres backend would be the natural next step, but it is not needed to
justify the model.

### Concurrency

**v0.1 assumes at most one active driver per run.** There is no lease or
fencing token, and `Engine.Drive` refreshes state from the journal on each
iteration but does not claim to prevent a second driver from racing. Callers
that run multiple processes against the same journal must coordinate that
themselves. Adding a lease is on the roadmap.

## 5. Durability semantics

> Rewind gives **at-least-once tool execution**. Tools that honor a stable
> idempotency key turn that into an effectively-once user-visible effect.
> Rewind refuses to retry a non-idempotent call whose outcome is unknown.

The idempotency key is `<runID>:<callID>`, computed deterministically and
stored in `tool_requested` so it survives a crash. If a provider omits tool
call IDs, `Engine.Drive` assigns `call_<turn>_<index>` before journaling the
assistant message.

### Failure matrix

| Crash point | Last journal state | Resume behaviour | Risk |
|---|---|---|---|
| before `run_created` commits | no run | cannot resume | none; nothing happened |
| after `run_created`, before provider returns | `run_created` | re-issue the LLM turn | tokens may be spent twice |
| after `llm_completed`, before `tool_requested` | `llm_completed` with pending calls | execute the next call normally | none |
| after `tool_requested`, before `Tool.Execute` | pending call, `requested=true` | idempotent → execute; non-idempotent → `needs_attention` | conservative: a non-idempotent call that never ran still needs attention |
| during `Tool.Execute`, unknown outcome | pending call, `requested=true` | same as above | none if the tool is idempotent; otherwise a human must check |
| after `Tool.Execute`, before `tool_completed` commits | pending call, `requested=true` | same as above | same as above |
| after `tool_completed` | pending call resolved | move to the next call / LLM turn | none |
| after `llm_completed` with no tool calls, before `run_completed` | `llm_completed` | re-fold sees no pending call… see note below | tokens may be spent twice |
| after `run_completed` | terminal | no-op | none |

Note: `Engine.Drive` always appends `run_completed` immediately after an
assistant message with no tool calls, inside the same turn of the loop. If the
process dies between the two appends, the journal ends with `llm_completed`
with no tool calls and no terminal event. Resume would call the provider again
for one more turn. That is acceptable (the provider is side-effect free) but
worth knowing; a later version can recognise "last assistant message has no
tool calls" as implicitly complete.

### Errors

- **Provider error** — `Drive` returns the error and leaves the journal
  untouched for that turn. The run stays `running`; a later `Resume` retries.
  There is no automatic retry loop in v0.1.
- **Tool error** — recorded as `tool_completed.error` and fed back to the model
  as a tool result. The run continues; the model decides what to do.
- **Unknown tool name** — `run_needs_attention`; the engine never invents a
  result.
- **Context cancellation during `Execute`** — the engine returns without
  journaling `tool_completed`. The call remains `requested`; the normal retry
  rules apply on the next resume.
- **Step budget exceeded** — `run_failed`; v0.1 counts LLM turns only.

`run_needs_attention` is terminal in v0.1. Manual resolution is future work.

## 6. Engine / fold algorithm

`Engine.Drive(runID)` loops:

1. load the journal and `Fold` it;
2. if terminal → stop;
3. if a tool call is pending → resolve it (§5) and loop;
4. if `LLMSteps >= MaxSteps` → append `run_failed` and loop;
5. build a `Request` from `State.Messages` + sorted tool specs, call the
   provider, append `llm_completed`;
6. if the assistant message has no tool calls → append `run_completed`;
7. loop.

Because every iteration re-folds the journal, `Drive` only ever acts on the
first unresolved step. That is what makes a crash simply "the loop ends and
someone calls `Resume` later".

Determinism details:

- `Registry.Specs()` is sorted by tool name, so the same registry produces the
  same request every time.
- Tool call IDs are normalized when missing (§5).
- `State.Usage` sums provider-reported tokens across turns.
- Time and duration fields are informational and are not part of replay
  correctness.

## 7. Providers

```go
type Provider interface {
    Name() string
    Complete(ctx context.Context, req Request) (Response, error)
}
```

- `provider/openai` — OpenAI-compatible `/chat/completions`, **non-streaming**
  in v0.1. Messages and tools are mapped to the wire format; tool-call
  arguments are validated as JSON; `usage` is mapped to `Usage`.
- `provider/scripted` — deterministic responses for tests and the offline demo.
  It picks the response by the number of assistant turns already in the
  request, so it is stateless across a resume.

Provider credentials and base URL are supplied by the caller on every process
start; the journal stores the provider *name* and model for inspection, not
secrets.

### Streaming (next)

The planned streaming path accumulates SSE deltas into one assistant message
and journals only the completed message. A crash mid-stream simply re-issues
the turn (tokens may be spent twice); partial tokens are not journaled, so
there is no half-written assistant message to reconcile.

## 8. Tools

```go
type Tool interface {
    Spec() ToolSpec
    Idempotent() bool
    Execute(ctx context.Context, call ToolCall, idempotencyKey string) (string, error)
}
```

How to honor the idempotency key in a real tool:

- store a unique row keyed by the key and return the stored result on replay;
- pass it to a downstream API's idempotency header;
- or derive the effect from the key itself.

If a tool cannot do either, it must return `Idempotent() == false`. Its first
execution is still safe (the engine has not journaled `tool_requested` yet).
Only re-execution after an interruption is blocked.

The CLI's built-in tools are `get_time` (idempotent) and, in the offline demo,
`send_email` backed by an in-memory idempotent outbox.

## 9. Replay and debugging

Implemented in v0.1:

- `rewind trace <run>` — formatted timeline from events: model, token usage,
  tool args, idempotency keys, durations, errors.
- `rewind replay <run>` — rebuild the full transcript and final answer from the
  journal, offline. No provider or tool is called.
- `rewind.Fold` is exported, so tests and tools can inspect state directly.

Planned:

- **counterfactual fork** — start a new run from a journal prefix with a new
  system prompt or model; record which recorded steps were reused;
- **deterministic re-drive** — replay recorded provider responses and tool
  results through the real engine and assert the event sequence is identical
  (a snapshot test for agent behaviour);
- **trace UI** — a small HTML viewer embedded with `go:embed`, reading the same
  journal.

## 10. Testing

Current coverage:

- engine run with tool call: event order, message reconstruction, idempotency
  key derivation;
- crash injection at `tool_completed`: fresh engine resumes, idempotent tool is
  re-executed with the same key, run completes, nothing else repeats;
- transient provider failure: run remains resumable and completes after resume;
- non-idempotent in-flight call: `needs_attention`, tool is **not** retried;
- step budget: run fails after the configured number of LLM turns;
- SQLite store: persistence across reopen, sequence allocation, duplicate run
  rejection, `ListRuns`, `ErrRunNotFound`;
- OpenAI provider: request/response mapping against `httptest`, HTTP error
  surfacing;
- demo: one delivery, one deduplicated attempt, six events.

The crash tests work by wrapping `rewind.Store` and failing one specific
`Append`, which models a process dying at that exact instruction.

Future: table-driven tests for every row of the failure matrix, `Fold` fuzzing
with malformed journals, and race tests once a lease exists.

## 11. Alternatives considered

- **Temporal / Restate / Inngest** — excellent durable execution, but a heavy
  runtime and a generic workflow model. Rewind is a library with one file.
- **LangGraph-style graph runtimes in Go** — a graph DSL buys branching and
  fan-out we do not need yet, and adds surface area to a resume story that is
  the whole point of this project.
- **Vendor SDK checkpoints** (e.g. a framework's thread store) — convenient
  until you change provider or want to inspect the journal yourself.
- **A plain JSONL file** — tempting for the journal, but loses transactions,
  sequence allocation, and queryability. SQLite is the smallest thing that
  keeps those.
- **Retrying every tool** — simple, and wrong for payments/emails. The
  `Idempotent()` contract plus `needs_attention` is the explicit alternative.

## 12. Open questions

- Should a missing `run_completed` after a no-tool assistant turn be treated as
  implicit completion by `Fold`? (See §5 note.)
- How should retryable vs. permanent provider errors be classified without
  coupling to vendor error types?
- Do we need journal compaction for very long runs? (Probably keep the full
  journal; add a projection table later.)
- What is the right redaction story for arguments/results that contain secrets
  or PII? A pluggable `Redactor` on append is the likely answer.
- Should `needs_attention` be resolvable in-process (e.g. "I checked, mark the
  call as done with this result") or only through a CLI command?
