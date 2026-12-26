package rewind

import (
	"fmt"
	"sort"
)

// Registry maps tool names to implementations.
type Registry struct {
	tools map[string]Tool
}

// NewRegistry builds a registry from the given tools. A nil tool is ignored.
func NewRegistry(tools ...Tool) *Registry {
	r := &Registry{tools: make(map[string]Tool, len(tools))}
	for _, t := range tools {
		if t != nil {
			r.tools[t.Spec().Name] = t
		}
	}
	return r
}

// Register adds a tool. It returns an error for a nil tool, an unnamed tool,
// or a name that is already registered.
func (r *Registry) Register(t Tool) error {
	if t == nil {
		return fmt.Errorf("rewind: nil tool")
	}
	name := t.Spec().Name
	if name == "" {
		return fmt.Errorf("rewind: tool with empty name")
	}
	if r.tools == nil {
		r.tools = make(map[string]Tool)
	}
	if _, exists := r.tools[name]; exists {
		return fmt.Errorf("rewind: tool %q already registered", name)
	}
	r.tools[name] = t
	return nil
}

// Get looks a tool up by name.
func (r *Registry) Get(name string) (Tool, bool) {
	if r == nil {
		return nil, false
	}
	t, ok := r.tools[name]
	return t, ok
}

// Names returns the registered tool names in sorted order.
func (r *Registry) Names() []string {
	if r == nil {
		return nil
	}
	names := make([]string, 0, len(r.tools))
	for name := range r.tools {
		names = append(names, name)
	}
	sort.Strings(names)
	return names
}

// Specs returns the tool descriptions in a deterministic order, so that the
// same journal always produces the same provider request.
func (r *Registry) Specs() []ToolSpec {
	if r == nil {
		return nil
	}
	specs := make([]ToolSpec, 0, len(r.tools))
	for _, name := range r.Names() {
		specs = append(specs, r.tools[name].Spec())
	}
	return specs
}
