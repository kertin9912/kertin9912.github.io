GO ?= go

.PHONY: build test vet fmt demo tidy clean

build:
	$(GO) build -trimpath -o bin/rewind ./cmd/rewind

test:
	$(GO) test ./...

vet:
	$(GO) vet ./...

fmt:
	gofmt -w .

demo:
	$(GO) run ./cmd/rewind demo

tidy:
	$(GO) mod tidy

clean:
	rm -rf bin
