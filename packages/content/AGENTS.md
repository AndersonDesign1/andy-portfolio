<!-- BEGIN:graft-agent-rules -->

## Graft

This project's content is managed by Graft. Read the docs installed with it before you write Graft code: they match this project's version, and what you remember or find online may not.

- `node_modules/@usegraft/cli/docs/index.md` lists every page. It links to your framework's guide, which comes with that framework's package. The paths start from this file's folder; in a workspace, `node_modules` can be in a folder above it.
- The `graft` MCP server reads and writes the content. Call `describe_schema` before you write any. Without it, `npx --no graft content` and `npx --no graft schema` do the same from a terminal.
- `npx --no graft check` checks every content file, and `npx --no graft doctor` says what is set up and what to do next. `--no` runs the CLI installed here, or stops: if it does, install this project's packages first.
- Every Graft error has a `fix`. Do what it says, then try again.

`npx --no graft agents` writes this block again. Keep your own notes outside the markers.

<!-- END:graft-agent-rules -->
