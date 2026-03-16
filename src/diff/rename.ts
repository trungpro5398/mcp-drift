import type { ToolDefinition, DiffFinding } from "../utils/types.js";
import { computeSimilarity } from "./semantic.js";

interface RenameCandidate {
  removed: ToolDefinition;
  added: ToolDefinition;
  nameScore: number;
  descScore: number;
  schemaScore: number;
  combined: number;
}

export function detectRenames(
  server: string,
  removed: ToolDefinition[],
  added: ToolDefinition[],
  threshold = 0.6
): { renames: DiffFinding[]; unmatchedRemoved: ToolDefinition[]; unmatchedAdded: ToolDefinition[] } {
  if (removed.length === 0 || added.length === 0) {
    return { renames: [], unmatchedRemoved: removed, unmatchedAdded: added };
  }

  const candidates: RenameCandidate[] = [];

  for (const r of removed) {
    for (const a of added) {
      const nameScore = nameSimilarity(r.name, a.name);
      const descScore = computeSimilarity(r.description, a.description);
      const schemaScore = schemaSimilarity(r.inputSchema, a.inputSchema);

      // Weighted combination: name matters most, then schema, then description
      const combined = nameScore * 0.4 + schemaScore * 0.35 + descScore * 0.25;

      if (combined >= threshold) {
        candidates.push({ removed: r, added: a, nameScore, descScore, schemaScore, combined });
      }
    }
  }

  // Sort by combined score descending, greedy matching
  candidates.sort((a, b) => b.combined - a.combined);

  const matchedRemoved = new Set<string>();
  const matchedAdded = new Set<string>();
  const renames: DiffFinding[] = [];

  for (const c of candidates) {
    if (matchedRemoved.has(c.removed.name) || matchedAdded.has(c.added.name)) continue;

    matchedRemoved.add(c.removed.name);
    matchedAdded.add(c.added.name);

    renames.push({
      server,
      tool: `${c.removed.name} -> ${c.added.name}`,
      type: "tool-renamed",
      severity: "high",
      message: `Tool "${c.removed.name}" likely renamed to "${c.added.name}" (${(c.combined * 100).toFixed(0)}% match)`,
      details: {
        before: c.removed.name,
        after: c.added.name,
        similarity: c.combined,
      },
    });
  }

  const unmatchedRemoved = removed.filter((r) => !matchedRemoved.has(r.name));
  const unmatchedAdded = added.filter((a) => !matchedAdded.has(a.name));

  return { renames, unmatchedRemoved, unmatchedAdded };
}

// ── Name Similarity ─────────────────────────────────────────
// Handles common rename patterns: camelCase <-> snake_case, prefixes, etc.

function nameSimilarity(a: string, b: string): number {
  if (a === b) return 1.0;

  const tokensA = tokenizeName(a);
  const tokensB = tokenizeName(b);

  if (tokensA.length === 0 && tokensB.length === 0) return 1.0;
  if (tokensA.length === 0 || tokensB.length === 0) return 0.0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  const intersection = new Set([...setA].filter((x) => setB.has(x)));
  const union = new Set([...setA, ...setB]);

  // Jaccard similarity
  return intersection.size / union.size;
}

function tokenizeName(name: string): string[] {
  return name
    .replace(/([a-z])([A-Z])/g, "$1 $2") // camelCase
    .replace(/[_\-./]/g, " ")             // separators
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

// ── Schema Similarity ───────────────────────────────────────

function schemaSimilarity(a: Record<string, unknown>, b: Record<string, unknown>): number {
  const propsA = Object.keys((a?.properties as Record<string, unknown>) ?? {});
  const propsB = Object.keys((b?.properties as Record<string, unknown>) ?? {});

  if (propsA.length === 0 && propsB.length === 0) return 1.0;
  if (propsA.length === 0 || propsB.length === 0) return 0.0;

  const setA = new Set(propsA);
  const setB = new Set(propsB);
  const intersection = new Set([...setA].filter((x) => setB.has(x)));
  const union = new Set([...setA, ...setB]);

  return intersection.size / union.size;
}
