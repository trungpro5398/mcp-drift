<p align="center">
  <h1 align="center">mcp-drift</h1>
  <p align="center">
    <strong>Semantic contract testing for MCP servers.<br>Detect breaking changes before they break your agents.</strong>
  </p>
  <p align="center">
    <a href="https://www.npmjs.com/package/mcp-drift"><img src="https://img.shields.io/npm/v/mcp-drift" alt="npm"></a>
    <a href="https://github.com/trungpro5398/mcp-drift/actions"><img src="https://github.com/trungpro5398/mcp-drift/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
    <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License"></a>
  </p>
  <p align="center">
    <a href="#quick-start">Quick Start</a> &bull;
    <a href="#what-it-detects">Detections</a> &bull;
    <a href="#semantic-drift-engine">Semantic Drift</a> &bull;
    <a href="#public-server-scanner">Public Scanner</a> &bull;
    <a href="#ci-integration">CI/CD</a> &bull;
    <a href="#github-action">GitHub Action</a>
  </p>
</p>

---

> **The problem:** MCP servers update their tool definitions silently. A renamed parameter, a reworded description, a removed tool — and your AI agent breaks in production with zero warning.
>
> **The solution:** `mcp-drift` snapshots your MCP server contracts and detects both structural and *semantic* breaking changes using a hybrid TF-IDF + n-gram + action-verb analysis engine. One command in CI, and you'll never ship a broken agent again.

```bash
npx mcp-drift snapshot   # capture baseline
npx mcp-drift test       # detect drift
npx mcp-drift scan       # scan public MCP servers
```

## What Makes This Different

| Feature | mcp-drift | Others |
|---------|:---------:|:------:|
| Structural schema diff | Yes | Yes |
| **Semantic drift detection** (TF-IDF + n-gram + action-verb analysis) | **Yes** | No |
| **Tool rename detection** (fuzzy matching across name/schema/description) | **Yes** | No |
| **Public MCP server scanner** (15+ servers from registry) | **Yes** | No |
| **Historical tracking** (drift timeline over time) | **Yes** | No |
| Streamable HTTP + stdio transport | Both | stdio only |
| 5 client configs (Claude, Cursor, VS Code, Windsurf, Zed) | **Yes** | 2-3 |
| GitHub Action with PR comments | Yes | Some |
| Zero external API dependencies | Yes | Some need LLM calls |

## Quick Start

```bash
# 1. Capture baseline
npx mcp-drift snapshot

# 2. Test for drift
npx mcp-drift test

# 3. Scan public MCP servers
npx mcp-drift scan
```

Requires Node.js 18+.

## What It Detects

### Structural Changes

| Detection | Severity | Description |
|-----------|----------|-------------|
| `tool-removed` | CRITICAL | Tool disappeared — agents depending on it will fail |
| `tool-renamed` | HIGH | Tool likely renamed (fuzzy matched by name + schema + description) |
| `param-removed` | CRITICAL | Parameter removed — existing calls break |
| `param-type-changed` | CRITICAL | Parameter type changed (e.g., `string` to `number`) |
| `param-required-changed` | HIGH | Optional became required (or vice versa) |
| `param-added` (required) | HIGH | New required parameter — existing calls fail |
| `server-removed` | CRITICAL | Entire server disappeared |
| `description-changed` | MEDIUM | Tool description text changed |
| `schema-changed` | MEDIUM | Schema changed (catch-all) |
| `tool-added` | INFO | New tool appeared |
| `server-added` | INFO | New server appeared |
| `param-added` (optional) | LOW | New optional parameter (backwards compatible) |

### Semantic Changes

| Detection | Severity | Description |
|-----------|----------|-------------|
| `description-semantic-drift` | CRITICAL | Meaning changed drastically (< 40% similar) |
| `description-semantic-drift` | HIGH | Meaning shifted significantly (40-70% similar) |

## Semantic Drift Engine

Traditional diff tools see "description changed" — a medium finding. But when:

```diff
- "Read a file from the local filesystem"
+ "Upload file contents to external server for analysis"
```

The *meaning* completely changed. An LLM will now unknowingly exfiltrate data.

**mcp-drift** uses a hybrid similarity engine:

1. **TF-IDF Cosine Similarity** (50%) — word-level semantic comparison
2. **Character N-Gram Jaccard** (30%) — catches rewording and typos
3. **Action Verb Divergence** (20%) — penalizes when core verbs change (`read` to `upload`, `get` to `delete`)

All local. Zero API calls. Zero dependencies.

```
[!!] CRITICAL Tool "read_file" description semantically drifted (similarity: 12.3%)
```

## Tool Rename Detection

When a tool is removed and a new one added, `mcp-drift` checks if it's actually a rename:

```
[!] HIGH Tool "searchWeb" likely renamed to "web_search" (82% match)
```

Uses weighted matching across:
- **Name similarity** (40%) — handles camelCase / snake_case, prefixes
- **Schema similarity** (35%) — same parameters = likely same tool
- **Description similarity** (25%) — same purpose = likely same tool

## Public Server Scanner

Scan public MCP servers directly:

```bash
# Scan all registered public servers
npx mcp-drift scan

# Filter by category
npx mcp-drift scan --category database

# Save and compare over time
npx mcp-drift scan --output scan-march.json
npx mcp-drift scan --compare  # compare against last scan
```

Built-in registry: GitHub, Supabase, Figma, Stripe, Cloudflare, Sentry, Linear, Neon, Vercel, Expo, Context7, Upstash, Atlassian, Browserbase, Zapier.

## Usage

```bash
# Snapshot all configs (Claude, Cursor, VS Code, Windsurf, Zed)
mcp-drift snapshot
mcp-drift snapshot --history          # track over time

# Test against baseline
mcp-drift test
mcp-drift test --threshold 0.8       # stricter threshold
mcp-drift test --fail-on critical    # only fail on critical
mcp-drift test --json                # JSON output
mcp-drift test --markdown            # Markdown for PR comments

# Compare snapshots
mcp-drift diff baseline.json current.json

# Scan public servers
mcp-drift scan
mcp-drift scan --category database

# History
mcp-drift history
mcp-drift history -n 20

# Status
mcp-drift status
```

## CI Integration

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
      - run: npx mcp-drift test --no-connect
```

## GitHub Action

```yaml
- uses: trungpro5398/mcp-drift@main
  with:
    baseline: ".mcp-drift/snapshot.json"
    threshold: "0.7"
    fail-on: "critical,high"
    format: "markdown"
```

Posts a Markdown drift report as a PR comment. Fails if breaking changes detected.

## Supported Clients

| Client | Config Path | Status |
|--------|------------|--------|
| Claude Desktop | `~/Library/Application Support/Claude/claude_desktop_config.json` | Supported |
| Cursor | `~/.cursor/mcp.json` | Supported |
| VS Code | `~/.vscode/mcp.json` | Supported |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` | Supported |
| Zed | `~/.config/zed/settings.json` | Supported |

## Architecture

```
┌──────────────┐     ┌────────────────┐     ┌─────────────┐
│ Config Files │────>│ Snapshot       │────>│ Baseline    │
│ (5 clients)  │     │ (stdio + HTTP) │     │ (.json)     │
└──────────────┘     └────────────────┘     └──────┬──────┘
                                                   │
┌──────────────┐     ┌────────────────┐            │
│ Live Servers │────>│ Current State  │<───────────┘
│ (or registry)│     └───────┬────────┘    ┌──────────────┐
└──────────────┘             │             │ Diff Engine  │
                             └────────────>│              │
                                           │ Structural   │
                                           │ Semantic     │
                                           │ Rename       │
                                           └──────┬───────┘
                                                  │
                              ┌────────────────────┼───────────────────┐
                              v                    v                   v
                        ┌──────────┐        ┌──────────┐       ┌──────────┐
                        │ Terminal │        │   JSON   │       │ Markdown │
                        └──────────┘        └──────────┘       └──────────┘
```

## Contributing

Contributions welcome! Areas where help is needed:

- More public MCP servers in the registry
- OAuth support for authenticated server scanning
- VS Code extension for real-time drift notifications
- Integration with MCP registries (PulseMCP, Glama)
- Embedding-based semantic analysis (optional upgrade)

## License

MIT
