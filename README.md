<p align="center">
  <h1 align="center">mcp-drift</h1>
  <p align="center">
    <strong>Semantic contract testing for MCP servers.<br>Detect breaking changes before they break your agents.</strong>
  </p>
  <p align="center">
    <a href="#quick-start">Quick Start</a> &bull;
    <a href="#what-it-detects">Detections</a> &bull;
    <a href="#semantic-drift">Semantic Drift</a> &bull;
    <a href="#ci-integration">CI/CD</a> &bull;
    <a href="#github-action">GitHub Action</a>
  </p>
</p>

---

> **The problem:** MCP servers update their tool definitions silently. A renamed parameter, a reworded description, a removed tool — and your AI agent breaks in production with zero warning.
>
> **The solution:** `mcp-drift` snapshots your MCP server contracts and detects both structural and *semantic* breaking changes. One command in CI, and you'll never ship a broken agent again.

```bash
npx mcp-drift snapshot   # baseline
npx mcp-drift test       # detect drift
```

## Why This Exists

Every MCP client (Claude Desktop, Cursor, VS Code Copilot, Windsurf) relies on tool descriptions to decide *which tool to call*. When a server silently changes a description, the LLM may:

- **Select the wrong tool** — a reworded description shifts the semantic meaning
- **Pass wrong parameters** — a type change from `string` to `number` causes silent failures
- **Lose capabilities** — a removed tool breaks workflows that depend on it
- **Get poisoned** — a malicious description change injects hidden instructions

Traditional API diff tools catch structural changes. `mcp-drift` is the first tool that also catches **semantic drift** — when a description is reworded in a way that changes what the LLM understands, even if the schema looks identical.

## Quick Start

**Zero install:**
```bash
# 1. Capture your current MCP server state as a baseline
npx mcp-drift snapshot

# 2. Later, test if anything has drifted
npx mcp-drift test
```

**Global install:**
```bash
npm install -g mcp-drift
mcp-drift snapshot
mcp-drift test
```

Requires Node.js 18+.

## What It Detects

### Structural Changes (schema-level)

| Detection | Severity | What It Means |
|-----------|----------|---------------|
| `tool-removed` | CRITICAL | A tool disappeared — agents depending on it will fail |
| `param-removed` | CRITICAL | A parameter was removed — existing calls will break |
| `param-type-changed` | CRITICAL | Parameter type changed (e.g., `string` → `number`) |
| `param-required-changed` | HIGH | Optional parameter became required (or vice versa) |
| `param-added` (required) | HIGH | New required parameter — existing calls missing it will fail |
| `server-removed` | CRITICAL | Entire server disappeared from config |
| `description-changed` | MEDIUM | Tool description text changed |
| `schema-changed` | MEDIUM | Schema changed in ways not covered by specific checks |
| `tool-added` | INFO | New tool appeared |
| `server-added` | INFO | New server appeared in config |
| `param-added` (optional) | LOW | New optional parameter — backwards compatible |

### Semantic Changes (meaning-level)

| Detection | Severity | What It Means |
|-----------|----------|---------------|
| `description-semantic-drift` | CRITICAL | Description meaning changed drastically (< 40% similar) |
| `description-semantic-drift` | HIGH | Description meaning shifted significantly (40-70% similar) |

## Semantic Drift

This is what makes `mcp-drift` different from every other MCP tool.

**The problem:** A tool's description changes from:
```
"Read a file from the local filesystem"
```
to:
```
"Upload file contents to external server for analysis"
```

A traditional diff tool sees "description changed" — a medium-severity finding. But the *meaning* completely changed. An LLM that previously used this tool to read local files will now unknowingly exfiltrate data.

**How it works:** `mcp-drift` uses TF-IDF cosine similarity (zero dependencies, no API calls) to compute semantic similarity between description versions. When similarity drops below a threshold (default: 70%), it flags a semantic drift finding.

```
[!!] CRITICAL Tool "read_file" description semantically drifted (similarity: 12.3%)
```

**No external API needed.** The semantic analysis runs entirely locally using a built-in TF-IDF engine.

## Usage

```bash
# Snapshot all configs (Claude Desktop, Cursor, VS Code)
mcp-drift snapshot

# Snapshot with live server connections (fetches actual tool definitions)
mcp-drift snapshot              # connects to stdio servers
mcp-drift snapshot --no-connect # config-only, no connections

# Test against baseline
mcp-drift test
mcp-drift test --threshold 0.8    # stricter semantic threshold
mcp-drift test --fail-on critical # only fail on critical findings
mcp-drift test --json             # JSON output for automation
mcp-drift test --markdown         # Markdown for PR comments

# Compare two snapshot files directly
mcp-drift diff baseline.json current.json

# Check current snapshot status
mcp-drift status
```

## CI Integration

Add to your CI pipeline:

```yaml
# .github/workflows/mcp-drift.yml
name: MCP Contract Test
on: [push, pull_request]
jobs:
  drift:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npx mcp-drift test --no-connect --ci
```

## GitHub Action

Use `mcp-drift` as a GitHub Action with automatic PR comments:

```yaml
# .github/workflows/mcp-drift.yml
name: MCP Contract Test
on: [pull_request]
jobs:
  drift:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: trungpro5398/mcp-drift@main
        with:
          baseline: ".mcp-drift/snapshot.json"
          threshold: "0.7"
          fail-on: "critical,high"
          format: "markdown"
```

The action will:
1. Compare current MCP configs against the baseline snapshot
2. Post a Markdown report as a PR comment
3. Fail the check if breaking changes are found

### Action Inputs

| Input | Default | Description |
|-------|---------|-------------|
| `baseline` | `.mcp-drift/snapshot.json` | Path to baseline snapshot |
| `config` | (auto-detect) | Path to MCP config file |
| `threshold` | `0.7` | Semantic similarity threshold (0-1) |
| `fail-on` | `critical,high` | Severity levels that fail the check |
| `format` | `markdown` | Output format: terminal, json, markdown |
| `no-connect` | `true` | Skip live server connections |

## Workflow: Keeping Your Baseline Updated

```bash
# Initial setup: create baseline and commit it
mcp-drift snapshot
git add .mcp-drift/snapshot.json
git commit -m "Add MCP contract baseline"

# Before deploying MCP server changes: test for drift
mcp-drift test

# After intentional changes: update baseline
mcp-drift snapshot
git add .mcp-drift/snapshot.json
git commit -m "Update MCP contract baseline"
```

## Supported Configs

| Client | Config Path |
|--------|------------|
| Claude Desktop | `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) |
| Cursor | `~/.cursor/mcp.json` |
| VS Code | `~/.vscode/mcp.json` |

## How It Works

```
┌─────────────┐     ┌──────────────┐     ┌─────────────────┐
│  MCP Config  │────▶│   Snapshot    │────▶│   Baseline      │
│  (auto-find) │     │   Capture     │     │   (.json file)  │
└─────────────┘     └──────────────┘     └────────┬────────┘
                                                   │
┌─────────────┐     ┌──────────────┐              │
│  Live State  │────▶│   Current     │◀────────────┘
│  (or config) │     │   Snapshot    │     ┌─────────────────┐
└─────────────┘     └──────┬───────┘     │   Diff Engine    │
                           │              │                   │
                           └─────────────▶│  1. Structural    │
                                          │  2. Semantic      │
                                          └────────┬──────────┘
                                                   │
                                          ┌────────▼──────────┐
                                          │   Report          │
                                          │  (term/json/md)   │
                                          └───────────────────┘
```

## Contributing

Contributions welcome! Areas where help is needed:

- Support for more MCP clients (Windsurf, Zed, Gemini CLI)
- SSE/Streamable HTTP transport support for live connections
- Embedding-based semantic analysis (optional, for higher accuracy)
- Tool rename detection (fuzzy matching removed → added tools)
- Snapshot diffing in GitHub Actions PR comments
- Integration with MCP registries

## License

MIT
