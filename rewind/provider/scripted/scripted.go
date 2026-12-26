// Package scripted provides a deterministic in-memory Provider for tests,
// examples, and the offline `rewind demo`.
package scripted

import (
	"context"
	"fmt"

	"github.com/kertin9912/rewind"
)

// Provider replays a fixed list of responses, one per assistant turn.
type Provider struct {
	name      string
	responses []rewind.Response
}

// New returns a Provider that serves responses in order.
func New(responses ...rewind.Response) *Provider {
	return &Provider{name: "scripted", responses: responses}
}

// Name implements rewind.Provider.
func (p *Provider) Name() string {
	if p.name == "" {
		return "scripted"
	}
	return p.name
}

// Complete implements rewind.Provider.
//
// The response is chosen by the number of assistant turns already in the
// conversation, not by an in-memory cursor. A resumed process rebuilds the
// conversation from the journal, so it naturally receives the next response.
func (p *Provider) Complete(ctx context.Context, req rewind.Request) (rewind.Response, error) {
	if err := ctx.Err(); err != nil {
		return rewind.Response{}, err
	}

	turn := 0
	for _, m := range req.Messages {
		if m.Role == rewind.RoleAssistant {
			turn++
		}
	}
	if turn >= len(p.responses) {
		return rewind.Response{}, fmt.Errorf("scripted: no response for assistant turn %d", turn+1)
	}
	return p.responses[turn], nil
}
