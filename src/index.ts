#!/usr/bin/env node

import { Command } from "commander";
import ora from "ora";
import chalk from "chalk";
import { discoverConfigs, loadConfigFromFile } from "./snapshot/config.js";
import { captureServer } from "./snapshot/capture.js";
import { saveSnapshot, loadSnapshot, getSnapshotPath } from "./snapshot/store.js";
import { saveToHistory, listHistory, getLastNSnapshots } from "./snapshot/history.js";
import { diffSnapshots } from "./diff/index.js";
import { formatTerminal } from "./reporter/terminal.js";
import { formatJSON } from "./reporter/json.js";
import { formatMarkdown } from "./reporter/markdown.js";
import { PUBLIC_SERVERS, type RegistryServer } from "./utils/registry.js";
import type { Snapshot, McpConfigFile, ServerConfig } from "./utils/types.js";

const VERSION = "2.0.0";

const program = new Command();

program
  .name("mcp-drift")
  .version(VERSION)
  .description("Semantic contract testing for MCP servers. Detect breaking changes before they break your agents.");

// ── snapshot command ────────────────────────────────────────

program
  .command("snapshot")
  .description("Capture a baseline snapshot of all MCP server tool definitions")
  .option("-c, --config <path>", "Path to MCP config file")
  .option("-o, --output <path>", "Output snapshot file path")
  .option("--no-connect", "Skip live server connections (config-only snapshot)")
  .option("--timeout <ms>", "Connection timeout in milliseconds", "15000")
  .option("--history", "Also save to history for tracking drift over time")
  .action(async (opts) => {
    const spinner = ora("Discovering MCP configurations...").start();

    try {
      const configs = opts.config
        ? [await loadConfigFromFile(opts.config)].filter(Boolean) as McpConfigFile[]
        : await discoverConfigs();

      if (configs.length === 0) {
        spinner.fail("No MCP configurations found");
        process.exit(1);
      }

      const allServers = configs.flatMap((c) =>
        Object.entries(c.servers).map(([name, config]) => ({ name, config, source: c.source }))
      );

      spinner.text = `Capturing ${allServers.length} server(s)...`;

      const serverSnapshots = await Promise.all(
        allServers.map(async ({ name, config }) => {
          const result = await captureServer(name, config, {
            timeout: parseInt(opts.timeout),
            noConnect: !opts.connect,
          });
          return result.snapshot;
        })
      );

      const snapshot: Snapshot = {
        version: 1,
        timestamp: new Date().toISOString(),
        servers: serverSnapshots,
      };

      const path = await saveSnapshot(snapshot, opts.output);
      spinner.succeed(`Snapshot saved: ${path}`);

      if (opts.history) {
        const histPath = await saveToHistory(snapshot);
        console.log(chalk.gray(`  History: ${histPath}`));
      }

      const totalTools = serverSnapshots.reduce((a, s) => a + s.tools.length, 0);
      console.log(chalk.gray(`  ${serverSnapshots.length} server(s), ${totalTools} tool(s) captured`));

      for (const s of serverSnapshots) {
        const toolCount = s.tools.length > 0 ? chalk.green(`${s.tools.length} tools`) : chalk.gray("0 tools");
        console.log(chalk.gray(`  - ${s.name}: ${toolCount}`));
      }
    } catch (err) {
      spinner.fail(`Error: ${(err as Error).message}`);
      process.exit(1);
    }
  });

// ── test command ────────────────────────────────────────────

program
  .command("test")
  .description("Test current MCP servers against baseline snapshot (CI-friendly)")
  .option("-b, --baseline <path>", "Path to baseline snapshot file")
  .option("-c, --config <path>", "Path to MCP config file")
  .option("--no-connect", "Skip live server connections")
  .option("--timeout <ms>", "Connection timeout in milliseconds", "15000")
  .option("--threshold <0-1>", "Semantic similarity threshold", "0.7")
  .option("--fail-on <levels>", "Severity levels that cause failure (comma-separated)", "critical,high")
  .option("--json", "Output JSON format")
  .option("--markdown", "Output Markdown format")
  .action(async (opts) => {
    const spinner = ora("Loading baseline snapshot...").start();

    try {
      const baseline = await loadSnapshot(opts.baseline);
      if (!baseline) {
        spinner.fail(
          `No baseline snapshot found. Run ${chalk.bold("mcp-drift snapshot")} first.`
        );
        process.exit(1);
      }

      spinner.text = "Capturing current state...";

      const configs = opts.config
        ? [await loadConfigFromFile(opts.config)].filter(Boolean) as McpConfigFile[]
        : await discoverConfigs();

      if (configs.length === 0) {
        spinner.fail("No MCP configurations found");
        process.exit(1);
      }

      const allServers = configs.flatMap((c) =>
        Object.entries(c.servers).map(([name, config]) => ({ name, config }))
      );

      const serverSnapshots = await Promise.all(
        allServers.map(async ({ name, config }) => {
          const result = await captureServer(name, config, {
            timeout: parseInt(opts.timeout),
            noConnect: !opts.connect,
          });
          return result.snapshot;
        })
      );

      const current: Snapshot = {
        version: 1,
        timestamp: new Date().toISOString(),
        servers: serverSnapshots,
      };

      spinner.text = "Analyzing drift...";

      const failOn = (opts.failOn as string).split(",").map((s: string) => s.trim()) as any[];
      const report = diffSnapshots(baseline, current, {
        semanticThreshold: parseFloat(opts.threshold),
        failOn,
      });

      spinner.stop();

      if (opts.json) {
        console.log(formatJSON(report));
      } else if (opts.markdown) {
        console.log(formatMarkdown(report));
      } else {
        console.log(formatTerminal(report));
      }

      if (report.summary.breaking) {
        process.exit(1);
      }
    } catch (err) {
      spinner.fail(`Error: ${(err as Error).message}`);
      process.exit(1);
    }
  });

// ── diff command ────────────────────────────────────────────

program
  .command("diff")
  .description("Compare two snapshot files")
  .argument("<baseline>", "Path to baseline snapshot")
  .argument("<current>", "Path to current snapshot")
  .option("--threshold <0-1>", "Semantic similarity threshold", "0.7")
  .option("--json", "Output JSON format")
  .option("--markdown", "Output Markdown format")
  .action(async (baselinePath, currentPath, opts) => {
    try {
      const baseline = await loadSnapshot(baselinePath);
      const current = await loadSnapshot(currentPath);

      if (!baseline) {
        console.error(chalk.red(`Baseline snapshot not found: ${baselinePath}`));
        process.exit(1);
      }
      if (!current) {
        console.error(chalk.red(`Current snapshot not found: ${currentPath}`));
        process.exit(1);
      }

      const report = diffSnapshots(baseline, current, {
        semanticThreshold: parseFloat(opts.threshold),
      });

      if (opts.json) {
        console.log(formatJSON(report));
      } else if (opts.markdown) {
        console.log(formatMarkdown(report));
      } else {
        console.log(formatTerminal(report));
      }

      if (report.summary.breaking) {
        process.exit(1);
      }
    } catch (err) {
      console.error(chalk.red(`Error: ${(err as Error).message}`));
      process.exit(1);
    }
  });

// ── scan command ────────────────────────────────────────────

program
  .command("scan")
  .description("Scan public MCP servers from the registry and generate a report")
  .option("--servers <names>", "Comma-separated server names to scan (default: all)")
  .option("--category <cat>", "Filter by category")
  .option("--timeout <ms>", "Connection timeout per server", "10000")
  .option("--json", "Output JSON format")
  .option("--markdown", "Output Markdown format")
  .option("-o, --output <path>", "Save snapshot to file")
  .option("--compare", "Compare against last saved scan")
  .action(async (opts) => {
    const spinner = ora("Scanning public MCP servers...").start();

    try {
      let servers: RegistryServer[] = PUBLIC_SERVERS;

      if (opts.servers) {
        const names = new Set((opts.servers as string).split(",").map((s: string) => s.trim()));
        servers = servers.filter((s) => names.has(s.name));
      }
      if (opts.category) {
        servers = servers.filter((s) => s.category === opts.category);
      }

      spinner.text = `Scanning ${servers.length} public server(s)...`;

      const results: { server: RegistryServer; tools: number; error?: string }[] = [];
      const serverSnapshots = await Promise.all(
        servers.map(async (server) => {
          const config: ServerConfig = {
            name: server.name,
            url: server.url,
            transport: "streamable-http",
          };

          spinner.text = `Scanning ${server.name} (${server.provider})...`;

          const result = await captureServer(server.name, config, {
            timeout: parseInt(opts.timeout),
          });

          results.push({
            server,
            tools: result.snapshot.tools.length,
            error: result.error,
          });

          return result.snapshot;
        })
      );

      const snapshot: Snapshot = {
        version: 1,
        timestamp: new Date().toISOString(),
        servers: serverSnapshots,
      };

      spinner.stop();

      // Display scan results
      console.log("");
      console.log(chalk.bold("  MCP Public Server Scan"));
      console.log(chalk.gray(`  ${new Date().toISOString()}`));
      console.log(chalk.gray("  " + "─".repeat(60)));
      console.log("");

      for (const r of results) {
        const status = r.error
          ? chalk.red(`ERR: ${r.error}`)
          : chalk.green(`${r.tools} tools`);
        console.log(`  ${chalk.bold(r.server.name)} ${chalk.gray(`(${r.server.provider})`)} — ${status}`);
      }

      const connected = results.filter((r) => !r.error).length;
      const totalTools = results.reduce((a, r) => a + r.tools, 0);
      console.log("");
      console.log(chalk.gray("  " + "─".repeat(60)));
      console.log(`  ${chalk.bold(`${connected}/${servers.length}`)} servers responded, ${chalk.bold(String(totalTools))} total tools`);
      console.log("");

      // Save snapshot
      if (opts.output) {
        const { writeFile } = await import("node:fs/promises");
        await writeFile(opts.output, JSON.stringify(snapshot, null, 2));
        console.log(chalk.gray(`  Snapshot saved: ${opts.output}`));
      }

      // Compare against last scan
      if (opts.compare) {
        const lastScan = await loadSnapshot(opts.output ?? getSnapshotPath("public-scan.json"));
        if (lastScan) {
          console.log("");
          console.log(chalk.bold("  Drift Analysis vs. Last Scan"));
          const report = diffSnapshots(lastScan, snapshot);
          if (opts.json) {
            console.log(formatJSON(report));
          } else if (opts.markdown) {
            console.log(formatMarkdown(report));
          } else {
            console.log(formatTerminal(report));
          }
        }
      }

      // Save as latest public scan
      await saveSnapshot(snapshot, getSnapshotPath("public-scan.json"));
    } catch (err) {
      spinner.fail(`Error: ${(err as Error).message}`);
      process.exit(1);
    }
  });

// ── history command ─────────────────────────────────────────

program
  .command("history")
  .description("Show snapshot history and drift timeline")
  .option("-n, --count <n>", "Number of recent snapshots to show", "10")
  .action(async (opts) => {
    const entries = await listHistory();
    const count = parseInt(opts.count);

    if (entries.length === 0) {
      console.log(chalk.yellow("No history found. Use `mcp-drift snapshot --history` to start tracking."));
      return;
    }

    console.log("");
    console.log(chalk.bold("  MCP Drift — Snapshot History"));
    console.log(chalk.gray(`  ${entries.length} snapshot(s) total`));
    console.log("");

    for (const entry of entries.slice(0, count)) {
      console.log(chalk.gray(`  ${entry.timestamp}  ${entry.path}`));
    }

    // Show drift between last two
    if (entries.length >= 2) {
      const snapshots = await getLastNSnapshots(2);
      if (snapshots.length === 2) {
        console.log("");
        console.log(chalk.bold("  Latest Drift (most recent vs. previous):"));
        const report = diffSnapshots(snapshots[1], snapshots[0]);
        console.log(formatTerminal(report));
      }
    }
  });

// ── status command ──────────────────────────────────────────

program
  .command("status")
  .description("Show current snapshot status")
  .option("-b, --baseline <path>", "Path to baseline snapshot file")
  .action(async (opts) => {
    const path = opts.baseline ?? getSnapshotPath();
    const snapshot = await loadSnapshot(path);

    if (!snapshot) {
      console.log(chalk.yellow("No snapshot found. Run `mcp-drift snapshot` to create one."));
      return;
    }

    console.log("");
    console.log(chalk.bold("  MCP Drift — Baseline Status"));
    console.log(chalk.gray(`  Snapshot: ${path}`));
    console.log(chalk.gray(`  Created: ${snapshot.timestamp}`));
    console.log(chalk.gray(`  Servers: ${snapshot.servers.length}`));
    console.log("");

    for (const s of snapshot.servers) {
      console.log(`  ${chalk.bold(s.name)} [${s.config.transport}]`);
      console.log(chalk.gray(`    Tools: ${s.tools.length} | Hash: ${s.hash.slice(0, 12)}...`));
      for (const t of s.tools) {
        const descPreview = t.description.length > 60
          ? t.description.slice(0, 60) + "..."
          : t.description;
        console.log(chalk.gray(`    - ${t.name}: ${descPreview}`));
      }
    }
    console.log("");
  });

program.parse();
