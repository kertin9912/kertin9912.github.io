import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import styles from "./rewind.module.css";

const SOURCE_URL = "https://github.com/kertin9912/kertin9912.github.io/tree/main/rewind";
const DESIGN_URL = "https://github.com/kertin9912/kertin9912.github.io/blob/main/rewind/DESIGN.md";

export const metadata: Metadata = {
  title: "Rewind | Durable Agent Runtime in Go",
  description:
    "Rewind is a small, embeddable Go runtime for AI agents that journals every LLM and tool step to SQLite, resumes after crashes without repeating side effects, and replays runs offline.",
  alternates: {
    canonical: "/rewind",
  },
};

const EVENT_FLOW = [
  "run_created",
  "llm_completed",
  "tool_requested",
  "tool_completed",
  "llm_completed",
  "run_completed",
] as const;

const QUICKSTART = `cd rewind
go run ./cmd/rewind demo
go test ./...`;

const REAL_RUN = `export REWIND_MODEL=<model-id>
export OPENAI_API_KEY=sk-...
go run ./cmd/rewind run "What time is it in Shanghai?"
go run ./cmd/rewind trace <run-id>`;

export default function RewindPage() {
  return (
    <main className={styles.shell}>
      <section className={styles.hero}>
        <Link className={styles.backLink} href="/">
          ← Back to portfolio
        </Link>
        <p className={styles.eyebrow}>Go · Agent Infrastructure</p>
        <h1>Rewind</h1>
        <p className={styles.lede}>
          Rewind is a small, embeddable Go runtime for AI agents. It journals every LLM turn and tool call to SQLite,
          resumes a run after a crash without repeating completed side effects, and rebuilds the whole transcript offline.
        </p>
        <div className={styles.actions}>
          <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
            Source Code
          </a>
          <a href={DESIGN_URL} target="_blank" rel="noopener noreferrer">
            Design Doc
          </a>
          <a href="#quickstart">Try the demo</a>
        </div>
      </section>

      <section className={styles.grid} aria-label="Rewind capabilities">
        <article>
          <span>01</span>
          <h2>Journaled Steps</h2>
          <p>
            Every LLM response, tool request, and tool result is appended to a SQLite journal before the next step starts.
            Run state is a pure fold over those events.
          </p>
        </article>
        <article>
          <span>02</span>
          <h2>Crash-Safe Resume</h2>
          <p>
            A fresh process resumes from the first unresolved step. In-flight tool calls are retried with the same
            idempotency key, or stop as needs_attention when a retry would be unsafe.
          </p>
        </article>
        <article>
          <span>03</span>
          <h2>Offline Replay</h2>
          <p>
            Trace token usage, tool arguments, durations, and errors straight from the journal. Rebuild the conversation
            and final answer with no provider calls and no tool side effects.
          </p>
        </article>
      </section>

      <div className={styles.flow} aria-label="Example journal flow">
        {EVENT_FLOW.map((event, index) => (
          <Fragment key={`${event}-${index}`}>
            {index > 0 ? (
              <span className={styles.flowArrow} aria-hidden="true">
                →
              </span>
            ) : null}
            <code>{event}</code>
          </Fragment>
        ))}
      </div>

      <section id="quickstart" className={styles.installPanel}>
        <div>
          <p className={styles.eyebrow}>Quick start</p>
          <h2>Two commands, no API key</h2>
          <p className={styles.stepText}>
            Rewind requires Go 1.26+. The offline demo runs a scripted agent that sends an email, crashes before the tool
            result is journaled, then resumes in a fresh Engine. One email is delivered and one duplicate attempt is
            deduplicated.
          </p>
          <pre>
            <code>{QUICKSTART}</code>
          </pre>
          <p className={styles.stepText}>Then point it at any OpenAI-compatible endpoint:</p>
          <pre>
            <code>{REAL_RUN}</code>
          </pre>
        </div>
        <div className={styles.scopeCard}>
          <h3>v0.1.0-dev scope</h3>
          <ul>
            <li>Single Go binary + one SQLite file</li>
            <li>Append-only journal and pure fold</li>
            <li>Resume with stable idempotency keys</li>
            <li>OpenAI-compatible provider (non-streaming)</li>
            <li>CLI: run · resume · trace · replay · demo</li>
            <li>Crash-injection tests</li>
          </ul>
          <h3>Next</h3>
          <ul>
            <li>SSE streaming</li>
            <li>Human approvals</li>
            <li>Counterfactual replay / fork</li>
            <li>Leases for a single active driver</li>
          </ul>
        </div>
      </section>

      <section className={styles.semantics} aria-labelledby="semantics-title">
        <p className={styles.eyebrow}>Durability semantics</p>
        <h2 id="semantics-title">What happens when the process dies?</h2>
        <div className={styles.tableWrap}>
          <table>
            <thead>
              <tr>
                <th scope="col">Crash point</th>
                <th scope="col">Journal ends with</th>
                <th scope="col">On resume</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Before an LLM result is recorded</td>
                <td>
                  <code>run_created</code> / <code>tool_completed</code>
                </td>
                <td>Re-issue the LLM turn — at worst tokens are spent twice.</td>
              </tr>
              <tr>
                <td>
                  After <code>tool_requested</code>, before the result is recorded
                </td>
                <td>
                  <code>tool_requested</code>
                </td>
                <td>
                  Idempotent tool: re-execute with the same key. Non-idempotent: stop as <code>needs_attention</code>.
                </td>
              </tr>
              <tr>
                <td>After the tool result is recorded</td>
                <td>
                  <code>tool_completed</code>
                </td>
                <td>Continue to the next LLM turn.</td>
              </tr>
              <tr>
                <td>After the run finished</td>
                <td>
                  <code>run_completed</code>
                </td>
                <td>No-op.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className={styles.footnote}>
          The contract is at-least-once tool execution plus a stable idempotency key. Rewind does not claim exactly-once
          for non-idempotent side effects — it stops and asks instead of guessing.
        </p>
      </section>
    </main>
  );
}
