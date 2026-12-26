// Command rewind is the command line entry point for the Rewind agent runtime.
package main

import (
	"os"

	"github.com/kertin9912/rewind/internal/cli"
)

func main() {
	os.Exit(cli.Main(os.Args[1:]))
}
