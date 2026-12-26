// Package openai implements rewind.Provider against an OpenAI-compatible
// /chat/completions endpoint.
//
// It deliberately covers the non-streaming path first. Streaming (SSE) and
// provider-specific extensions are on the roadmap; see DESIGN.md.
package openai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/kertin9912/rewind"
)

// DefaultBaseURL is the OpenAI public API. Point BaseURL at any compatible
// endpoint (a proxy, a local server, another vendor) to use it instead.
const DefaultBaseURL = "https://api.openai.com/v1"

// Config configures a Provider.
type Config struct {
	// BaseURL is the API root, e.g. https://api.openai.com/v1. It must not
	// include /chat/completions.
	BaseURL string
	APIKey  string
	// HTTPClient is optional. The default client has a five minute timeout,
	// which callers can override with a context deadline.
	HTTPClient *http.Client
}

// Provider talks to an OpenAI-compatible chat completions API.
type Provider struct {
	baseURL string
	apiKey  string
	client  *http.Client
}

// New builds a Provider from cfg. An empty BaseURL selects DefaultBaseURL.
func New(cfg Config) *Provider {
	baseURL := strings.TrimRight(cfg.BaseURL, "/")
	if baseURL == "" {
		baseURL = DefaultBaseURL
	}
	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 5 * time.Minute}
	}
	return &Provider{baseURL: baseURL, apiKey: cfg.APIKey, client: client}
}

// Name implements rewind.Provider.
func (p *Provider) Name() string { return "openai" }

type chatToolCallFunction struct {
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
}

type chatToolCall struct {
	ID       string               `json:"id,omitempty"`
	Type     string               `json:"type,omitempty"`
	Function chatToolCallFunction `json:"function"`
}

type chatMessage struct {
	Role       string         `json:"role"`
	Content    string         `json:"content,omitempty"`
	ToolCalls  []chatToolCall `json:"tool_calls,omitempty"`
	ToolCallID string         `json:"tool_call_id,omitempty"`
	Name       string         `json:"name,omitempty"`
}

type chatToolFunction struct {
	Name        string          `json:"name"`
	Description string          `json:"description,omitempty"`
	Parameters  json.RawMessage `json:"parameters,omitempty"`
}

type chatTool struct {
	Type     string           `json:"type"`
	Function chatToolFunction `json:"function"`
}

type chatCompletionRequest struct {
	Model    string        `json:"model"`
	Messages []chatMessage `json:"messages"`
	Tools    []chatTool    `json:"tools,omitempty"`
}

type chatCompletionResponse struct {
	Choices []struct {
		Message struct {
			Content   string `json:"content"`
			ToolCalls []struct {
				ID       string `json:"id"`
				Type     string `json:"type"`
				Function struct {
					Name      string `json:"name"`
					Arguments string `json:"arguments"`
				} `json:"function"`
			} `json:"tool_calls"`
		} `json:"message"`
		FinishReason string `json:"finish_reason"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
		TotalTokens      int `json:"total_tokens"`
	} `json:"usage"`
	Error *struct {
		Message string `json:"message"`
		Type    string `json:"type"`
	} `json:"error,omitempty"`
}

// Complete implements rewind.Provider.
func (p *Provider) Complete(ctx context.Context, req rewind.Request) (rewind.Response, error) {
	if strings.TrimSpace(req.Model) == "" {
		return rewind.Response{}, errors.New("openai: request has no model")
	}

	body := chatCompletionRequest{Model: req.Model}
	for _, m := range req.Messages {
		cm := chatMessage{
			Role:       string(m.Role),
			Content:    m.Content,
			ToolCallID: m.ToolCallID,
			Name:       m.Name,
		}
		for _, tc := range m.ToolCalls {
			args := strings.TrimSpace(string(tc.Arguments))
			if args == "" {
				args = "{}"
			}
			cm.ToolCalls = append(cm.ToolCalls, chatToolCall{
				ID:       tc.ID,
				Type:     "function",
				Function: chatToolCallFunction{Name: tc.Name, Arguments: args},
			})
		}
		body.Messages = append(body.Messages, cm)
	}
	for _, t := range req.Tools {
		params := t.Parameters
		if len(params) == 0 {
			params = json.RawMessage(`{"type":"object","properties":{}}`)
		}
		body.Tools = append(body.Tools, chatTool{
			Type: "function",
			Function: chatToolFunction{
				Name:        t.Name,
				Description: t.Description,
				Parameters:  params,
			},
		})
	}

	payload, err := json.Marshal(body)
	if err != nil {
		return rewind.Response{}, fmt.Errorf("openai: encode request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, p.baseURL+"/chat/completions", bytes.NewReader(payload))
	if err != nil {
		return rewind.Response{}, fmt.Errorf("openai: build request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")
	if p.apiKey != "" {
		httpReq.Header.Set("Authorization", "Bearer "+p.apiKey)
	}

	httpResp, err := p.client.Do(httpReq)
	if err != nil {
		return rewind.Response{}, fmt.Errorf("openai: %w", err)
	}
	defer httpResp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(httpResp.Body, 16<<20))
	if err != nil {
		return rewind.Response{}, fmt.Errorf("openai: read response: %w", err)
	}
	if httpResp.StatusCode < 200 || httpResp.StatusCode >= 300 {
		return rewind.Response{}, fmt.Errorf("openai: %s: %s", httpResp.Status, snippet(string(raw), 512))
	}

	var parsed chatCompletionResponse
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return rewind.Response{}, fmt.Errorf("openai: decode response: %w", err)
	}
	if parsed.Error != nil {
		return rewind.Response{}, fmt.Errorf("openai: %s: %s", parsed.Error.Type, parsed.Error.Message)
	}
	if len(parsed.Choices) == 0 {
		return rewind.Response{}, errors.New("openai: response has no choices")
	}

	choice := parsed.Choices[0]
	msg := rewind.Message{Role: rewind.RoleAssistant, Content: choice.Message.Content}
	for i, tc := range choice.Message.ToolCalls {
		rawArgs := strings.TrimSpace(tc.Function.Arguments)
		var args json.RawMessage
		switch {
		case rawArgs == "":
			args = json.RawMessage(`{}`)
		case json.Valid([]byte(rawArgs)):
			args = json.RawMessage(rawArgs)
		default:
			return rewind.Response{}, fmt.Errorf("openai: tool call %d (%s) has invalid JSON arguments", i, tc.Function.Name)
		}
		msg.ToolCalls = append(msg.ToolCalls, rewind.ToolCall{
			ID:        tc.ID,
			Name:      tc.Function.Name,
			Arguments: args,
		})
	}

	return rewind.Response{
		Message:      msg,
		FinishReason: choice.FinishReason,
		Usage: rewind.Usage{
			PromptTokens:     parsed.Usage.PromptTokens,
			CompletionTokens: parsed.Usage.CompletionTokens,
			TotalTokens:      parsed.Usage.TotalTokens,
		},
	}, nil
}

func snippet(s string, max int) string {
	s = strings.TrimSpace(s)
	if len(s) <= max {
		return s
	}
	return s[:max] + "…"
}
