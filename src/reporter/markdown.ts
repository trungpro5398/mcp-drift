import type { DiffReport, DiffFinding } from "../utils/types.js";

export function formatMarkdown(report: DiffReport): string {
  const lines: string[] = [];

  lines.push("# MCP Drift Report");
  lines.push("");
  lines.push(`**Generated:** ${report.timestamp}`);
  lines.push("");

  // Summary table
  const s = report.summary;
  lines.push("## Summary");
  lines.push("");
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Servers scanned | ${s.totalServers} |`);
  lines.push(`| Changed | ${s.changedServers} |`);
  lines.push(`| Added | ${s.addedServers} |`);
  lines.push(`| Removed | ${s.removedServers} |`);
  lines.push(`| Breaking | ${s.breaking ? "YES" : "No"} |`);
  lines.push("");

  if (s.breaking) {
    lines.push("> **BREAKING CHANGES DETECTED**");
    lines.push("");
  }

  // Findings table
  const allFindings = report.servers.flatMap((s) => s.findings);
  if (allFindings.length > 0) {
    lines.push("## Findings");
    lines.push("");
    lines.push("| Severity | Server | Tool | Type | Message |");
    lines.push("|----------|--------|------|------|---------|");

    for (const f of allFindings) {
      lines.push(
        `| ${severityBadge(f)} | ${f.server} | ${f.tool} | \`${f.type}\` | ${f.message} |`
      );
    }
    lines.push("");
  }

  // Details for semantic drift
  const drifts = allFindings.filter((f) => f.type === "description-semantic-drift");
  if (drifts.length > 0) {
    lines.push("## Semantic Drift Details");
    lines.push("");

    for (const f of drifts) {
      lines.push(`### ${f.server} / ${f.tool}`);
      lines.push("");
      lines.push(`**Similarity:** ${((f.details?.similarity ?? 0) * 100).toFixed(1)}% (threshold: ${((f.details?.threshold ?? 0.7) * 100).toFixed(1)}%)`);
      lines.push("");
      lines.push("**Before:**");
      lines.push("```");
      lines.push(f.details?.before ?? "");
      lines.push("```");
      lines.push("");
      lines.push("**After:**");
      lines.push("```");
      lines.push(f.details?.after ?? "");
      lines.push("```");
      lines.push("");
    }
  }

  // No changes
  if (allFindings.length === 0) {
    lines.push("## Result");
    lines.push("");
    lines.push("No drift detected. All MCP server contracts are intact.");
    lines.push("");
  }

  return lines.join("\n");
}

function severityBadge(f: DiffFinding): string {
  switch (f.severity) {
    case "critical": return "**CRITICAL**";
    case "high": return "**HIGH**";
    case "medium": return "MEDIUM";
    case "low": return "LOW";
    case "info": return "INFO";
  }
}
