import type {
  Snapshot,
  DiffReport,
  DiffFinding,
  DiffSummary,
  ServerDiffReport,
} from "../utils/types.js";
import { diffTools } from "./structural.js";
import { analyzeDescriptionChanges } from "./semantic.js";

export interface DiffOptions {
  semanticThreshold?: number;
  failOn?: ("critical" | "high" | "medium" | "low")[];
}

const DEFAULT_FAIL_ON: ("critical" | "high")[] = ["critical", "high"];

export function diffSnapshots(
  baseline: Snapshot,
  current: Snapshot,
  options: DiffOptions = {}
): DiffReport {
  const { semanticThreshold = 0.7, failOn = DEFAULT_FAIL_ON } = options;

  const baseServers = new Map(baseline.servers.map((s) => [s.name, s]));
  const currServers = new Map(current.servers.map((s) => [s.name, s]));

  const serverReports: ServerDiffReport[] = [];
  const allFindings: DiffFinding[] = [];

  // Check removed servers
  for (const [name] of baseServers) {
    if (!currServers.has(name)) {
      const finding: DiffFinding = {
        server: name,
        tool: "*",
        type: "server-removed",
        severity: "critical",
        message: `Server "${name}" was removed`,
      };
      allFindings.push(finding);
      serverReports.push({ name, status: "removed", findings: [finding] });
    }
  }

  // Check added servers
  for (const [name] of currServers) {
    if (!baseServers.has(name)) {
      const finding: DiffFinding = {
        server: name,
        tool: "*",
        type: "server-added",
        severity: "info",
        message: `Server "${name}" was added`,
      };
      allFindings.push(finding);
      serverReports.push({ name, status: "added", findings: [finding] });
    }
  }

  // Diff existing servers
  for (const [name, baseServer] of baseServers) {
    const currServer = currServers.get(name);
    if (!currServer) continue;

    // Quick hash check
    if (baseServer.hash === currServer.hash) {
      serverReports.push({ name, status: "unchanged", findings: [] });
      continue;
    }

    // Structural diff
    const structural = diffTools(name, baseServer.tools, currServer.tools);

    // Semantic diff (only on description-changed findings)
    const semantic = analyzeDescriptionChanges(structural, semanticThreshold);

    const findings = [...structural, ...semantic];
    allFindings.push(...findings);

    serverReports.push({
      name,
      status: findings.length > 0 ? "changed" : "unchanged",
      findings,
    });
  }

  const summary = computeSummary(serverReports, allFindings, failOn);

  return {
    timestamp: new Date().toISOString(),
    baseline: "snapshot",
    current: "live",
    servers: serverReports,
    summary,
  };
}

function computeSummary(
  servers: ServerDiffReport[],
  findings: DiffFinding[],
  failOn: string[]
): DiffSummary {
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) {
    counts[f.severity]++;
  }

  const breaking = failOn.some(
    (level) => counts[level as keyof typeof counts] > 0
  );

  return {
    totalServers: servers.length,
    changedServers: servers.filter((s) => s.status === "changed").length,
    addedServers: servers.filter((s) => s.status === "added").length,
    removedServers: servers.filter((s) => s.status === "removed").length,
    findings: counts,
    breaking,
  };
}
