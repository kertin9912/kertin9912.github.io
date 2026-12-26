package cli

import (
	"encoding/json"
	"fmt"
	"io"
	"strings"

	"github.com/kertin9912/rewind"
)

func printTrace(w io.Writer, events []rewind.Event) {
	for _, ev := range events {
		switch ev.Kind {
		case rewind.KindRunCreated:
			var p rewind.RunCreated
			_ = json.Unmarshal(ev.Data, &p)
			fmt.Fprintf(w, "%3d  run_created       model=%s  goal=%q\n", ev.Seq, dash(p.Model), oneLine(p.Goal, 72))

		case rewind.KindLLMCompleted:
			var p rewind.LLMCompleted
			_ = json.Unmarshal(ev.Data, &p)
			what := "stop"
			if len(p.Message.ToolCalls) > 0 {
				names := make([]string, 0, len(p.Message.ToolCalls))
				for _, tc := range p.Message.ToolCalls {
					names = append(names, tc.Name)
				}
				what = "tool_calls=" + strings.Join(names, ",")
			}
			fmt.Fprintf(w, "%3d  llm_completed     %-6s tokens=%d/%d  %s\n",
				ev.Seq, formatMS(p.DurationMS), p.Usage.PromptTokens, p.Usage.CompletionTokens, what)
			if p.Message.Content != "" {
				fmt.Fprintf(w, "       %s\n", oneLine(p.Message.Content, 100))
			}

		case rewind.KindToolRequested:
			var p rewind.ToolRequested
			_ = json.Unmarshal(ev.Data, &p)
			fmt.Fprintf(w, "%3d  tool_requested    %s(%s)  args=%s\n", ev.Seq, p.Name, p.CallID, oneLine(string(p.Arguments), 80))
			fmt.Fprintf(w, "       idempotency_key=%s\n", p.IdempotencyKey)

		case rewind.KindToolCompleted:
			var p rewind.ToolCompleted
			_ = json.Unmarshal(ev.Data, &p)
			outcome := p.Output
			if p.Error != "" {
				outcome = "ERROR " + p.Error
			}
			fmt.Fprintf(w, "%3d  tool_completed    %s(%s)  %-6s %s\n", ev.Seq, p.Name, p.CallID, formatMS(p.DurationMS), oneLine(outcome, 80))

		case rewind.KindRunCompleted:
			var p rewind.RunCompleted
			_ = json.Unmarshal(ev.Data, &p)
			fmt.Fprintf(w, "%3d  run_completed     %s\n", ev.Seq, oneLine(p.Final, 100))

		case rewind.KindRunFailed:
			var p rewind.RunFailed
			_ = json.Unmarshal(ev.Data, &p)
			fmt.Fprintf(w, "%3d  run_failed        %s\n", ev.Seq, oneLine(p.Error, 100))

		case rewind.KindRunNeedsAttention:
			var p rewind.RunNeedsAttention
			_ = json.Unmarshal(ev.Data, &p)
			fmt.Fprintf(w, "%3d  needs_attention   %s\n", ev.Seq, oneLine(p.Reason, 100))

		default:
			fmt.Fprintf(w, "%3d  %-17s %s\n", ev.Seq, ev.Kind, oneLine(string(ev.Data), 80))
		}
	}
}

func printTranscript(w io.Writer, st rewind.State) {
	fmt.Fprintf(w, "run %s — reconstructed from journal (offline; no provider or tool calls)\n", st.RunID)
	fmt.Fprintf(w, "status: %s  ·  %d LLM turns  ·  %d tool calls  ·  %d events\n\n", st.Status, st.LLMSteps, st.ToolSteps, st.Events)

	for i, m := range st.Messages {
		switch m.Role {
		case rewind.RoleSystem:
			fmt.Fprintf(w, "[%d] system\n%s\n\n", i+1, indent(m.Content))
		case rewind.RoleUser:
			fmt.Fprintf(w, "[%d] user\n%s\n\n", i+1, indent(m.Content))
		case rewind.RoleAssistant:
			if len(m.ToolCalls) == 0 {
				fmt.Fprintf(w, "[%d] assistant\n%s\n\n", i+1, indent(m.Content))
				continue
			}
			fmt.Fprintf(w, "[%d] assistant → tool calls\n", i+1)
			for _, tc := range m.ToolCalls {
				fmt.Fprintf(w, "    %s(%s) args=%s\n", tc.Name, tc.ID, oneLine(string(tc.Arguments), 120))
			}
			if m.Content != "" {
				fmt.Fprintf(w, "%s\n", indent(m.Content))
			}
			fmt.Fprintln(w)
		case rewind.RoleTool:
			fmt.Fprintf(w, "[%d] tool %s (%s)\n%s\n\n", i+1, m.Name, m.ToolCallID, indent(m.Content))
		}
	}

	if st.Final != "" {
		fmt.Fprintf(w, "final answer:\n%s\n", indent(st.Final))
	}
	if st.Pending != nil {
		fmt.Fprintf(w, "\npending tool call: %s (%s), requested=%v\n", st.Pending.Call.Name, st.Pending.Call.ID, st.Pending.Requested)
	}
	if st.Error != "" {
		fmt.Fprintf(w, "\nnote: %s\n", st.Error)
	}
}

func printStatus(w io.Writer, st rewind.State) {
	fmt.Fprintf(w, "\nstatus: %s  ·  %d LLM turns  ·  %d tool calls  ·  %d events  ·  tokens %d/%d\n",
		st.Status, st.LLMSteps, st.ToolSteps, st.Events, st.Usage.PromptTokens, st.Usage.CompletionTokens)
	if st.Pending != nil {
		fmt.Fprintf(w, "pending tool call: %s (%s), requested=%v\n", st.Pending.Call.Name, st.Pending.Call.ID, st.Pending.Requested)
	}
	if st.Error != "" {
		fmt.Fprintf(w, "note: %s\n", st.Error)
	}
}

func oneLine(s string, max int) string {
	s = strings.Join(strings.Fields(s), " ")
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max-1]) + "…"
}

func indent(s string) string {
	lines := strings.Split(strings.TrimRight(s, "\n"), "\n")
	for i, line := range lines {
		lines[i] = "    " + line
	}
	return strings.Join(lines, "\n")
}

func formatMS(ms int64) string {
	switch {
	case ms <= 0:
		return "<1ms"
	case ms < 1000:
		return fmt.Sprintf("%dms", ms)
	default:
		return fmt.Sprintf("%.1fs", float64(ms)/1000)
	}
}

func dash(s string) string {
	if s == "" {
		return "-"
	}
	return s
}
