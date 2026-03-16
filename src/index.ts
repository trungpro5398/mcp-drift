#!/usr/bin/env node

import { Command } from "commander";
import ora from "ora";
import chalk from "chalk";
import { discoverConfigs, loadConfigFromFile } from "./snapshot/config.js";
import { captureServer } from "./snapshot/capture.js";
import { saveSnapshot, loadSnapshot, snapshotExists, getSnapshotPath } from "./snapshot/store.js";
import { diffSnapshots } from "./diff/index.js";
import { formatTerminal } from "./reporter/terminal.js";
import { formatJSON } from "./reporter/json.js";
import { formatMarkdown } from "./reporter/markdown.js";
import type { Snapshot, McpConfigFile, ServerConfig } from "./utils/types.js";

const program = new Command();

program
  .name("mcp-drift")
  .version("1.0.0")
  .description("Semantic contract testing for MCP servers. Detect breaking changes before they break your agents.");

// ── snapshot command ────────────────────────────────────────

program
  .command("snapshot")
  .description("Capture a baseline snapshot of all MCP server tool definitions")
  .option("-c, --config <path>", "Path to MCP config file")
  .option("-o, --output <path>", "Output snapshot file path")
  .option("--no-connect", "Skip live server connections (config-only snapshot)")
  .option("--timeout <ms>", "Connection timeout in milliseconds", "15000")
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
          if (result.error) {
            spinner.text = `${name}: ${result.error}`;
          }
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

      console.log(chalk.gray(`  ${serverSnapshots.length} server(s), ${serverSnapshots.reduce((a, s) => a + s.tools.length, 0)} tool(s) captured`));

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
        console.log(chalk.gray(`    - ${t.name}`));
      }
    }
    console.log("");
  });

program.parse();
