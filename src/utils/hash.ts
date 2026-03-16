import { createHash } from "node:crypto";
import type { ToolDefinition } from "./types.js";

export function hashTools(tools: ToolDefinition[]): string {
  const sorted = [...tools].sort((a, b) => a.name.localeCompare(b.name));
  const canonical = JSON.stringify(sorted);
  return createHash("sha256").update(canonical).digest("hex");
}

export function hashString(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}
