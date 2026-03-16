// ── Core Types ──────────────────────────────────────────────

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ServerConfig {
  name: string;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  transport: "stdio" | "sse" | "streamable-http";
}

export interface Snapshot {
  version: 1;
  timestamp: string;
  servers: ServerSnapshot[];
}

export interface ServerSnapshot {
  name: string;
  config: ServerConfig;
  tools: ToolDefinition[];
  hash: string; // SHA-256 of sorted tool definitions
}

// ── Diff Types ──────────────────────────────────────────────

export type DiffSeverity = "critical" | "high" | "medium" | "low" | "info";

export interface DiffFinding {
  server: string;
  tool: string;
  type: DiffType;
  severity: DiffSeverity;
  message: string;
  details?: DiffDetails;
}

export type DiffType =
  | "tool-removed"
  | "tool-added"
  | "tool-renamed"
  | "param-removed"
  | "param-added"
  | "param-type-changed"
  | "param-required-changed"
  | "description-changed"
  | "description-semantic-drift"
  | "schema-changed"
  | "server-removed"
  | "server-added";

export interface DiffDetails {
  before?: string;
  after?: string;
  similarity?: number;
  threshold?: number;
  params?: { name: string; before?: string; after?: string }[];
}

// ── Config File Types ───────────────────────────────────────

export interface McpConfigFile {
  source: string; // "claude-desktop" | "cursor" | "vscode" | "file"
  path: string;
  servers: Record<string, ServerConfig>;
}

// ── Report Types ────────────────────────────────────────────

export interface DiffReport {
  timestamp: string;
  baseline: string; // snapshot file path
  current: string; // "live" or snapshot file path
  servers: ServerDiffReport[];
  summary: DiffSummary;
}

export interface ServerDiffReport {
  name: string;
  status: "unchanged" | "changed" | "added" | "removed";
  findings: DiffFinding[];
}

export interface DiffSummary {
  totalServers: number;
  changedServers: number;
  addedServers: number;
  removedServers: number;
  findings: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
  };
  breaking: boolean;
}
