package demo_test

import (
	"context"
	"testing"

	"github.com/kertin9912/rewind/internal/demo"
)

func TestDemoDeliversOnceAcrossCrash(t *testing.T) {
	summary, err := demo.Run(context.Background())
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if summary.EmailsDelivered != 1 {
		t.Fatalf("emails delivered = %d, want 1", summary.EmailsDelivered)
	}
	if summary.DuplicateAttempts != 1 {
		t.Fatalf("duplicate attempts = %d, want 1", summary.DuplicateAttempts)
	}
	if summary.LLMSteps != 2 || summary.ToolSteps != 1 || summary.Events != 6 {
		t.Fatalf("unexpected summary: %+v", summary)
	}
	if summary.RunID == "" || summary.Final == "" {
		t.Fatalf("missing run id or final answer: %+v", summary)
	}
}
