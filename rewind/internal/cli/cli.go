// Package cli implements the `rewind` command line interface.
package cli

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
	"text/tabwriter"

	"github.com/kertin9912/rewind"
	"github.com/kertin9912/rewind/internal/demo"
	"github.com/kertin9912/rewind/provider/openai"
	"github.com/kertin9912/rewind/store/sqlite"
)

const usage = `Rewind — a durable, replayable agent runtime.

Usage:
  rewind run [flags] <goal>      start a new run
  rewind resume [flags] <run>    continue a run from its journal
  rewind trace [flags] <run>     print the event timeline
  rewind replay [flags] <run>    rebuild a run offline from its journal
  rewind runs [flags]            list runs in a journal
  rewind demo                    offline crash-and-resume demo (no API key)
  rewind version

Journal:
  --db <path>   SQLite database (default $REWIND_DB or ./rewind.db)

Provider (run/resume):
  --base-url <url>   OpenAI-compatible API root
                     ($REWIND_BASE_URL or $OPENAI_BASE_URL or https://api.openai.com/v1)
  --api-key <key>    API key ($REWIND_API_KEY or $OPENAI_API_KEY)
  --model <id>       model id for a new run ($REWIND_MODEL); persisted in the journal

Run "rewind <command> -h" for the flags of a command.
`

// Main runs the CLI with args = os.Args[1:] and returns the process exit code.
func Main(args []string) int {
	if len(args) == 0 {
		fmt.Fprint(os.Stderr, usage)
		return 2
	}

	switch args[0] {
	case "run":
		return runCmd(args[1:])
	case "resume":
		return resumeCmd(args[1:])
	case "trace":
		return traceCmd(args[1:])
	case "replay":
		return replayCmd(args[1:])
	case "runs":
		return runsCmd(args[1:])
	case "demo":
		return demoCmd(args[1:])
	case "version", "-v", "--version":
		fmt.Printf("rewind %s\n", rewind.Version)
		return 0
	case "help", "-h", "--help":
		fmt.Print(usage)
		return 0
	default:
		fmt.Fprintf(os.Stderr, "rewind: unknown command %q\n\n", args[0])
		fmt.Fprint(os.Stderr, usage)
		return 2
	}
}

func defaultDB() string {
	if v := strings.TrimSpace(os.Getenv("REWIND_DB")); v != "" {
		return v
	}
	return "rewind.db"
}

func envAny(keys ...string) string {
	for _, key := range keys {
		if v := strings.TrimSpace(os.Getenv(key)); v != "" {
			return v
		}
	}
	return ""
}

func parseFlags(fs *flag.FlagSet, args []string) (code int, ok bool) {
	err := fs.Parse(args)
	switch {
	case err == nil:
		return 0, true
	case errors.Is(err, flag.ErrHelp):
		return 0, false
	default:
		return 2, false
	}
}

func runCmd(args []string) int {
	fs := flag.NewFlagSet("rewind run", flag.ContinueOnError)
	dbPath := fs.String("db", defaultDB(), "path to the SQLite journal")
	model := fs.String("model", envAny("REWIND_MODEL"), "model id (or $REWIND_MODEL)")
	baseURL := fs.String("base-url", envAny("REWIND_BASE_URL", "OPENAI_BASE_URL"), "OpenAI-compatible API root")
	apiKey := fs.String("api-key", envAny("REWIND_API_KEY", "OPENAI_API_KEY"), "API key")
	system := fs.String("system", "", "system prompt")
	maxSteps := fs.Int("max-steps", rewind.DefaultMaxSteps, "maximum LLM turns")
	if code, ok := parseFlags(fs, args); !ok {
		return code
	}

	goal := strings.Join(fs.Args(), " ")
	if strings.TrimSpace(goal) == "" {
		fmt.Fprintln(os.Stderr, "rewind run: a goal is required, e.g. `rewind run \"What time is it?\"`")
		return 2
	}
	if strings.TrimSpace(*model) == "" {
		fmt.Fprintln(os.Stderr, "rewind run: --model (or $REWIND_MODEL) is required")
		return 2
	}

	store, err := sqlite.Open(*dbPath)
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		return 1
	}
	defer store.Close()

	engine := &rewind.Engine{
		Store:    store,
		Provider: openai.New(openai.Config{BaseURL: *baseURL, APIKey: *apiKey}),
		Tools:    defaultTools(),
		MaxSteps: *maxSteps,
	}
	res, err := engine.Run(context.Background(), goal, rewind.RunOptions{Model: *model, System: *system})
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		if res.RunID != "" {
			fmt.Fprintf(os.Stderr, "run %s is still resumable:\n  rewind resume %s\n", res.RunID, res.RunID)
		}
		return 1
	}
	printOutcome(os.Stdout, res)
	if res.State.Status != rewind.StatusCompleted {
		return 1
	}
	return 0
}

func resumeCmd(args []string) int {
	fs := flag.NewFlagSet("rewind resume", flag.ContinueOnError)
	dbPath := fs.String("db", defaultDB(), "path to the SQLite journal")
	baseURL := fs.String("base-url", envAny("REWIND_BASE_URL", "OPENAI_BASE_URL"), "OpenAI-compatible API root")
	apiKey := fs.String("api-key", envAny("REWIND_API_KEY", "OPENAI_API_KEY"), "API key")
	maxSteps := fs.Int("max-steps", rewind.DefaultMaxSteps, "maximum LLM turns")
	if code, ok := parseFlags(fs, args); !ok {
		return code
	}
	if fs.NArg() != 1 {
		fmt.Fprintln(os.Stderr, "rewind resume: exactly one run id is required")
		return 2
	}
	runID := fs.Arg(0)

	store, err := sqlite.Open(*dbPath)
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		return 1
	}
	defer store.Close()

	engine := &rewind.Engine{
		Store:    store,
		Provider: openai.New(openai.Config{BaseURL: *baseURL, APIKey: *apiKey}),
		Tools:    defaultTools(),
		MaxSteps: *maxSteps,
	}
	res, err := engine.Resume(context.Background(), runID)
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		return 1
	}
	printOutcome(os.Stdout, res)
	if res.State.Status != rewind.StatusCompleted {
		return 1
	}
	return 0
}

func printOutcome(w io.Writer, res rewind.Result) {
	st := res.State
	fmt.Fprintf(w, "run %s\n", st.RunID)
	fmt.Fprintf(w, "status: %s (%d LLM turns, %d tool calls, %d events)\n", st.Status, st.LLMSteps, st.ToolSteps, st.Events)
	if st.Final != "" {
		fmt.Fprintf(w, "\n%s\n", st.Final)
	}
	if st.Error != "" {
		fmt.Fprintf(w, "\nnote: %s\n", st.Error)
	}
	if st.Pending != nil {
		fmt.Fprintf(w, "\npending tool call: %s (%s), requested=%v\n", st.Pending.Call.Name, st.Pending.Call.ID, st.Pending.Requested)
	}
}

func traceCmd(args []string) int {
	fs := flag.NewFlagSet("rewind trace", flag.ContinueOnError)
	dbPath := fs.String("db", defaultDB(), "path to the SQLite journal")
	if code, ok := parseFlags(fs, args); !ok {
		return code
	}
	if fs.NArg() != 1 {
		fmt.Fprintln(os.Stderr, "rewind trace: exactly one run id is required")
		return 2
	}

	store, err := sqlite.Open(*dbPath)
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		return 1
	}
	defer store.Close()

	st, events, err := loadRun(context.Background(), store, fs.Arg(0))
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		return 1
	}
	printTrace(os.Stdout, events)
	printStatus(os.Stdout, st)
	return 0
}

func replayCmd(args []string) int {
	fs := flag.NewFlagSet("rewind replay", flag.ContinueOnError)
	dbPath := fs.String("db", defaultDB(), "path to the SQLite journal")
	if code, ok := parseFlags(fs, args); !ok {
		return code
	}
	if fs.NArg() != 1 {
		fmt.Fprintln(os.Stderr, "rewind replay: exactly one run id is required")
		return 2
	}

	store, err := sqlite.Open(*dbPath)
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		return 1
	}
	defer store.Close()

	st, _, err := loadRun(context.Background(), store, fs.Arg(0))
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		return 1
	}
	printTranscript(os.Stdout, st)
	return 0
}

func runsCmd(args []string) int {
	fs := flag.NewFlagSet("rewind runs", flag.ContinueOnError)
	dbPath := fs.String("db", defaultDB(), "path to the SQLite journal")
	if code, ok := parseFlags(fs, args); !ok {
		return code
	}

	store, err := sqlite.Open(*dbPath)
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		return 1
	}
	defer store.Close()

	runs, err := store.ListRuns(context.Background())
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind:", err)
		return 1
	}
	if len(runs) == 0 {
		fmt.Fprintf(os.Stdout, "no runs in %s\n", *dbPath)
		return 0
	}

	w := tabwriter.NewWriter(os.Stdout, 0, 4, 2, ' ', 0)
	fmt.Fprintln(w, "RUN ID\tSTATUS\tCREATED\tGOAL")
	for _, run := range runs {
		status := "invalid"
		st, _, err := loadRun(context.Background(), store, run.ID)
		if err == nil {
			status = string(st.Status)
		}
		fmt.Fprintf(w, "%s\t%s\t%s\t%s\n", run.ID, status, run.CreatedAt.Local().Format("2006-01-02 15:04"), oneLine(run.Goal, 60))
	}
	_ = w.Flush()
	return 0
}

func demoCmd(args []string) int {
	fs := flag.NewFlagSet("rewind demo", flag.ContinueOnError)
	if code, ok := parseFlags(fs, args); !ok {
		return code
	}
	if fs.NArg() != 0 {
		fmt.Fprintln(os.Stderr, "rewind demo: this command takes no arguments")
		return 2
	}

	summary, err := demo.Run(context.Background())
	if err != nil {
		fmt.Fprintln(os.Stderr, "rewind demo:", err)
		return 1
	}

	fmt.Println("Rewind offline demo — no network, no API key")
	fmt.Println(strings.Repeat("-", 48))
	fmt.Printf("run:        %s\n", summary.RunID)
	fmt.Printf("journal:    %d events (%d LLM turns, %d tool call)\n", summary.Events, summary.LLMSteps, summary.ToolSteps)
	fmt.Printf("outbox:     %d email delivered, %d duplicate attempt deduplicated\n", summary.EmailsDelivered, summary.DuplicateAttempts)
	fmt.Println()
	fmt.Println("The tool ran, then the journal write failed — the process is gone.")
	fmt.Println("A fresh Engine resumed from SQLite, re-issued the pending call with the")
	fmt.Println("same idempotency key, and the outbox deduplicated it.")
	fmt.Printf("\nfinal: %s\n", summary.Final)
	return 0
}

func loadRun(ctx context.Context, store rewind.Store, runID string) (rewind.State, []rewind.Event, error) {
	events, err := store.Events(ctx, runID)
	if err != nil {
		return rewind.State{}, nil, err
	}
	st, err := rewind.Fold(runID, events)
	return st, events, err
}
