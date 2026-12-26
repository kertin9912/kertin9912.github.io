package openai_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/kertin9912/rewind"
	"github.com/kertin9912/rewind/provider/openai"
)

func TestCompleteMapsRequestAndResponse(t *testing.T) {
	var gotRequest map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/v1/chat/completions" {
			t.Errorf("unexpected request %s %s", r.Method, r.URL.Path)
		}
		if got := r.Header.Get("Authorization"); got != "Bearer test-key" {
			t.Errorf("Authorization = %q", got)
		}
		body, err := io.ReadAll(r.Body)
		if err != nil {
			t.Errorf("read body: %v", err)
		}
		if err := json.Unmarshal(body, &gotRequest); err != nil {
			t.Errorf("decode body: %v", err)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{
			"choices":[{
				"message":{
					"content":"",
					"tool_calls":[{"id":"call_42","type":"function","function":{"name":"get_time","arguments":"{}"}}]
				},
				"finish_reason":"tool_calls"
			}],
			"usage":{"prompt_tokens":11,"completion_tokens":7,"total_tokens":18}
		}`)
	}))
	defer server.Close()

	provider := openai.New(openai.Config{BaseURL: server.URL + "/v1", APIKey: "test-key"})
	resp, err := provider.Complete(context.Background(), rewind.Request{
		Model: "test-model",
		Messages: []rewind.Message{
			{Role: rewind.RoleSystem, Content: "be brief"},
			{Role: rewind.RoleUser, Content: "what time is it?"},
		},
		Tools: []rewind.ToolSpec{{
			Name:        "get_time",
			Description: "Return the time",
			Parameters:  json.RawMessage(`{"type":"object","properties":{}}`),
		}},
	})
	if err != nil {
		t.Fatalf("Complete: %v", err)
	}

	if gotRequest["model"] != "test-model" {
		t.Fatalf("model = %v", gotRequest["model"])
	}
	messages, _ := gotRequest["messages"].([]any)
	if len(messages) != 2 {
		t.Fatalf("messages len = %d, want 2", len(messages))
	}
	tools, _ := gotRequest["tools"].([]any)
	if len(tools) != 1 {
		t.Fatalf("tools len = %d, want 1", len(tools))
	}
	tool, _ := tools[0].(map[string]any)
	fn, _ := tool["function"].(map[string]any)
	if tool["type"] != "function" || fn["name"] != "get_time" {
		t.Fatalf("unexpected tool payload: %v", tool)
	}

	if len(resp.Message.ToolCalls) != 1 {
		t.Fatalf("tool calls = %v", resp.Message.ToolCalls)
	}
	tc := resp.Message.ToolCalls[0]
	if tc.ID != "call_42" || tc.Name != "get_time" || string(tc.Arguments) != "{}" {
		t.Fatalf("unexpected tool call: %+v", tc)
	}
	if resp.FinishReason != "tool_calls" {
		t.Fatalf("finish reason = %q", resp.FinishReason)
	}
	if resp.Usage.TotalTokens != 18 || resp.Usage.PromptTokens != 11 || resp.Usage.CompletionTokens != 7 {
		t.Fatalf("unexpected usage: %+v", resp.Usage)
	}
}

func TestCompleteReportsHTTPError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, `{"error":{"message":"slow down","type":"rate_limit"}}`, http.StatusTooManyRequests)
	}))
	defer server.Close()

	provider := openai.New(openai.Config{BaseURL: server.URL})
	_, err := provider.Complete(context.Background(), rewind.Request{
		Model:    "test-model",
		Messages: []rewind.Message{{Role: rewind.RoleUser, Content: "hi"}},
	})
	if err == nil {
		t.Fatal("expected an error for HTTP 429")
	}
	if !strings.Contains(err.Error(), "429") {
		t.Fatalf("error = %v, want it to mention 429", err)
	}
}
