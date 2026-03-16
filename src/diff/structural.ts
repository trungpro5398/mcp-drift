import type {
  ToolDefinition,
  ServerSnapshot,
  DiffFinding,
} from "../utils/types.js";
import { detectRenames } from "./rename.js";

export function diffTools(
  server: string,
  baseline: ToolDefinition[],
  current: ToolDefinition[]
): DiffFinding[] {
  const findings: DiffFinding[] = [];
  const baseMap = new Map(baseline.map((t) => [t.name, t]));
  const currMap = new Map(current.map((t) => [t.name, t]));

  // Collect removed and added for rename detection
  const removed = baseline.filter((t) => !currMap.has(t.name));
  const added = current.filter((t) => !baseMap.has(t.name));

  // Detect renames first
  const { renames, unmatchedRemoved, unmatchedAdded } = detectRenames(server, removed, added);
  findings.push(...renames);

  // Remaining removed tools (not renames)
  for (const tool of unmatchedRemoved) {
    findings.push({
      server,
      tool: tool.name,
      type: "tool-removed",
      severity: "critical",
      message: `Tool "${tool.name}" was removed`,
    });
  }

  // Remaining added tools (not renames)
  for (const tool of unmatchedAdded) {
    findings.push({
      server,
      tool: tool.name,
      type: "tool-added",
      severity: "info",
      message: `New tool "${tool.name}" added`,
    });
  }

  // Changed tools
  for (const [name, baseTool] of baseMap) {
    const currTool = currMap.get(name);
    if (!currTool) continue;

    // Description changed
    if (baseTool.description !== currTool.description) {
      findings.push({
        server,
        tool: name,
        type: "description-changed",
        severity: "medium",
        message: `Tool "${name}" description changed`,
        details: {
          before: baseTool.description,
          after: currTool.description,
        },
      });
    }

    // Schema changes
    findings.push(...diffSchema(server, name, baseTool.inputSchema, currTool.inputSchema));
  }

  return findings;
}

function diffSchema(
  server: string,
  tool: string,
  baseSchema: Record<string, unknown>,
  currSchema: Record<string, unknown>
): DiffFinding[] {
  const findings: DiffFinding[] = [];

  const baseProps = getProperties(baseSchema);
  const currProps = getProperties(currSchema);
  const baseRequired = getRequired(baseSchema);
  const currRequired = getRequired(currSchema);

  // Removed params
  for (const name of Object.keys(baseProps)) {
    if (!(name in currProps)) {
      findings.push({
        server,
        tool,
        type: "param-removed",
        severity: "critical",
        message: `Parameter "${name}" removed from "${tool}"`,
        details: { params: [{ name, before: JSON.stringify(baseProps[name]) }] },
      });
    }
  }

  // Added params
  for (const name of Object.keys(currProps)) {
    if (!(name in baseProps)) {
      const isRequired = currRequired.includes(name);
      findings.push({
        server,
        tool,
        type: "param-added",
        severity: isRequired ? "high" : "low",
        message: `Parameter "${name}" added to "${tool}"${isRequired ? " (required)" : ""}`,
        details: { params: [{ name, after: JSON.stringify(currProps[name]) }] },
      });
    }
  }

  // Changed params
  for (const name of Object.keys(baseProps)) {
    if (!(name in currProps)) continue;

    const baseProp = baseProps[name] as Record<string, unknown>;
    const currProp = currProps[name] as Record<string, unknown>;

    // Type changed
    if (baseProp.type !== currProp.type) {
      findings.push({
        server,
        tool,
        type: "param-type-changed",
        severity: "critical",
        message: `Parameter "${name}" type changed in "${tool}": ${baseProp.type} → ${currProp.type}`,
        details: {
          params: [{ name, before: String(baseProp.type), after: String(currProp.type) }],
        },
      });
    }

    // Required changed
    const wasRequired = baseRequired.includes(name);
    const isRequired = currRequired.includes(name);
    if (wasRequired !== isRequired) {
      findings.push({
        server,
        tool,
        type: "param-required-changed",
        severity: isRequired ? "high" : "low",
        message: `Parameter "${name}" in "${tool}" is now ${isRequired ? "required" : "optional"}`,
        details: {
          params: [{ name, before: wasRequired ? "required" : "optional", after: isRequired ? "required" : "optional" }],
        },
      });
    }
  }

  // Catch-all: full schema changed but no specific param changes
  if (
    findings.length === 0 &&
    JSON.stringify(baseSchema) !== JSON.stringify(currSchema)
  ) {
    findings.push({
      server,
      tool,
      type: "schema-changed",
      severity: "medium",
      message: `Tool "${tool}" schema changed`,
      details: {
        before: JSON.stringify(baseSchema, null, 2),
        after: JSON.stringify(currSchema, null, 2),
      },
    });
  }

  return findings;
}

function getProperties(schema: Record<string, unknown>): Record<string, unknown> {
  return (schema?.properties as Record<string, unknown>) ?? {};
}

function getRequired(schema: Record<string, unknown>): string[] {
  return (schema?.required as string[]) ?? [];
}
