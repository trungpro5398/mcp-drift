import chalk from "chalk";
import type { DiffReport, DiffFinding, DiffSeverity } from "../utils/types.js";

const SEVERITY_COLORS: Record<DiffSeverity, (s: string) => string> = {
  critical: chalk.red.bold,
  high: chalk.red,
  medium: chalk.yellow,
  low: chalk.blue,
  info: chalk.gray,
};

const SEVERITY_ICONS: Record<DiffSeverity, string> = {
  critical: "!!",
  high: "!",
  medium: "~",
  low: "-",
  info: "i",
};

export function formatTerminal(report: DiffReport): string {
  const lines: string[] = [];

  lines.push("");
  lines.push(chalk.bold("  MCP Drift Report"));
  lines.push(chalk.gray(`  ${report.timestamp}`));
  lines.push("");
  lines.push(chalk.gray("  " + "─".repeat(50)));
  lines.push("");

  for (const server of report.servers) {
    const statusIcon =
      server.status === "unchanged"
        ? chalk.green("PASS")
        : server.status === "added"
        ? chalk.blue("NEW")
        : server.status === "removed"
        ? chalk.red("REMOVED")
        : chalk.yellow("DRIFT");

    lines.push(`  ${statusIcon} ${chalk.bold(server.name)}`);

    if (server.findings.length === 0) {
      lines.push(chalk.green("    No changes detected"));
    }

    for (const f of server.findings) {
      lines.push(formatFinding(f));
    }

    lines.push("");
  }

  lines.push(chalk.gray("  " + "─".repeat(50)));
  lines.push("");
  lines.push(formatSummary(report));
  lines.push("");

  return lines.join("\n");
}

function formatFinding(f: DiffFinding): string {
  const color = SEVERITY_COLORS[f.severity];
  const icon = SEVERITY_ICONS[f.severity];
  let line = `    ${color(`[${icon}]`)} ${color(f.severity.toUpperCase())} ${f.message}`;

  if (f.details?.similarity !== undefined) {
    line += chalk.gray(` (${(f.details.similarity * 100).toFixed(1)}% similar)`);
  }

  if (f.details?.before && f.details?.after && f.type !== "description-semantic-drift") {
    const maxLen = 60;
    const before = f.details.before.length > maxLen
      ? f.details.before.slice(0, maxLen) + "..."
      : f.details.before;
    const after = f.details.after.length > maxLen
      ? f.details.after.slice(0, maxLen) + "..."
      : f.details.after;
    line += `\n      ${chalk.red("- " + before)}\n      ${chalk.green("+ " + after)}`;
  }

  return line;
}

function formatSummary(report: DiffReport): string {
  const s = report.summary;
  const parts: string[] = [];

  if (s.findings.critical > 0) parts.push(chalk.red.bold(`${s.findings.critical} critical`));
  if (s.findings.high > 0) parts.push(chalk.red(`${s.findings.high} high`));
  if (s.findings.medium > 0) parts.push(chalk.yellow(`${s.findings.medium} medium`));
  if (s.findings.low > 0) parts.push(chalk.blue(`${s.findings.low} low`));
  if (s.findings.info > 0) parts.push(chalk.gray(`${s.findings.info} info`));

  const total = Object.values(s.findings).reduce((a, b) => a + b, 0);

  let result = `  Summary: ${s.totalServers} server(s)`;
  if (s.changedServers > 0) result += `, ${s.changedServers} changed`;
  if (s.addedServers > 0) result += `, ${s.addedServers} added`;
  if (s.removedServers > 0) result += `, ${s.removedServers} removed`;
  result += "\n";

  if (total > 0) {
    result += `  Findings: ${parts.join(" · ")}`;
  } else {
    result += chalk.green("  No drift detected. All contracts intact.");
  }

  result += "\n";

  if (s.breaking) {
    result += "\n" + chalk.red.bold("  BREAKING CHANGES DETECTED — CI should fail");
  } else {
    result += "\n" + chalk.green.bold("  All contracts passed.");
  }

  return result;
}
