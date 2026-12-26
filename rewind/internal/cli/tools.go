package cli

import (
	"context"
	"encoding/json"
	"time"

	"github.com/kertin9912/rewind"
)

// defaultTools returns the small tool set the CLI exposes to a model. The
// library itself is tool-agnostic: embed Rewind and register your own.
func defaultTools() *rewind.Registry {
	return rewind.NewRegistry(clockTool{})
}

type clockTool struct{}

func (clockTool) Spec() rewind.ToolSpec {
	return rewind.ToolSpec{
		Name:        "get_time",
		Description: "Return the current UTC time in RFC 3339 format.",
		Parameters:  json.RawMessage(`{"type":"object","properties":{},"additionalProperties":false}`),
	}
}

func (clockTool) Idempotent() bool { return true }

func (clockTool) Execute(_ context.Context, _ rewind.ToolCall, _ string) (string, error) {
	return time.Now().UTC().Format(time.RFC3339), nil
}
