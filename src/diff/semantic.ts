import type { DiffFinding } from "../utils/types.js";

// ── Hybrid Semantic Similarity Engine ───────────────────────
// Combines TF-IDF cosine similarity with character n-gram
// Jaccard similarity for robust semantic drift detection.
// Zero dependencies. No external API calls.

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "will", "would", "could",
  "should", "may", "might", "shall", "can", "need", "dare", "ought",
  "used", "to", "of", "in", "for", "on", "with", "at", "by", "from",
  "as", "into", "through", "during", "before", "after", "above",
  "below", "between", "out", "off", "over", "under", "again",
  "further", "then", "once", "and", "but", "or", "nor", "not", "so",
  "very", "just", "about", "up", "down", "that", "this", "these",
  "those", "it", "its", "he", "she", "they", "them", "his", "her",
  "their", "we", "you", "i", "me", "my", "your", "our",
]);

// ── Action Verbs ────────────────────────────────────────────
// Words that drastically change meaning when swapped
const ACTION_VERBS = new Set([
  "read", "write", "delete", "create", "update", "execute", "run",
  "send", "upload", "download", "fetch", "get", "post", "put",
  "remove", "destroy", "kill", "stop", "start", "install", "deploy",
  "encrypt", "decrypt", "grant", "revoke", "allow", "deny", "block",
  "exfiltrate", "inject", "override", "bypass", "escalate", "impersonate",
]);

interface TokenVector {
  tokens: string[];
  tf: Map<string, number>;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_\-/]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function computeTF(tokens: string[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const t of tokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  const max = Math.max(...freq.values(), 1);
  const tf = new Map<string, number>();
  for (const [term, count] of freq) {
    tf.set(term, count / max);
  }
  return tf;
}

function buildIDF(docs: TokenVector[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const doc of docs) {
    const seen = new Set(doc.tokens);
    for (const term of seen) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }
  const n = docs.length;
  const idf = new Map<string, number>();
  for (const [term, count] of df) {
    idf.set(term, Math.log((n + 1) / (count + 1)) + 1);
  }
  return idf;
}

function tfidfVector(
  tv: TokenVector,
  idf: Map<string, number>,
  vocab: string[]
): number[] {
  return vocab.map((term) => {
    const tf = tv.tf.get(term) ?? 0;
    const idfVal = idf.get(term) ?? 0;
    return tf * idfVal;
  });
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

// ── Character N-Gram Jaccard ────────────────────────────────

function charNgrams(text: string, n = 3): Set<string> {
  const lower = text.toLowerCase();
  const grams = new Set<string>();
  for (let i = 0; i <= lower.length - n; i++) {
    grams.add(lower.slice(i, i + n));
  }
  return grams;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1.0;
  const intersection = new Set([...a].filter((x) => b.has(x)));
  const union = new Set([...a, ...b]);
  return intersection.size / union.size;
}

// ── Action Verb Divergence ──────────────────────────────────
// Penalizes when core action verbs change (e.g., "read" → "upload")

function actionVerbPenalty(textA: string, textB: string): number {
  const verbsA = tokenize(textA).filter((t) => ACTION_VERBS.has(t));
  const verbsB = tokenize(textB).filter((t) => ACTION_VERBS.has(t));

  if (verbsA.length === 0 && verbsB.length === 0) return 0;

  const setA = new Set(verbsA);
  const setB = new Set(verbsB);

  // Verbs present in A but not B (or vice versa) are concerning
  const onlyA = [...setA].filter((v) => !setB.has(v));
  const onlyB = [...setB].filter((v) => !setA.has(v));

  if (onlyA.length === 0 && onlyB.length === 0) return 0;

  // Penalty: 0.15 per changed verb, max 0.4
  return Math.min(0.4, (onlyA.length + onlyB.length) * 0.15);
}

// ── Hybrid Similarity ───────────────────────────────────────

export function computeSimilarity(textA: string, textB: string): number {
  if (textA === textB) return 1.0;
  if (!textA || !textB) return 0.0;

  const tokensA = tokenize(textA);
  const tokensB = tokenize(textB);

  if (tokensA.length === 0 && tokensB.length === 0) return 1.0;
  if (tokensA.length === 0 || tokensB.length === 0) return 0.0;

  // 1. TF-IDF Cosine Similarity (word-level)
  const tvA: TokenVector = { tokens: tokensA, tf: computeTF(tokensA) };
  const tvB: TokenVector = { tokens: tokensB, tf: computeTF(tokensB) };
  const idf = buildIDF([tvA, tvB]);
  const vocab = [...idf.keys()];
  const vecA = tfidfVector(tvA, idf, vocab);
  const vecB = tfidfVector(tvB, idf, vocab);
  const tfidfScore = cosineSimilarity(vecA, vecB);

  // 2. Character N-Gram Jaccard (character-level, catches typos/rewording)
  const ngramScore = jaccardSimilarity(charNgrams(textA), charNgrams(textB));

  // 3. Action Verb Penalty
  const verbPenalty = actionVerbPenalty(textA, textB);

  // Weighted combination: TF-IDF 50%, n-gram 30%, verb penalty 20%
  const raw = tfidfScore * 0.5 + ngramScore * 0.3 + (1 - verbPenalty) * 0.2;

  return Math.max(0, Math.min(1, raw));
}

// ── Semantic Drift Detection ────────────────────────────────

const DEFAULT_THRESHOLD = 0.7;

export function detectSemanticDrift(
  server: string,
  tool: string,
  before: string,
  after: string,
  threshold = DEFAULT_THRESHOLD
): DiffFinding | null {
  if (before === after) return null;

  const similarity = computeSimilarity(before, after);

  if (similarity < threshold) {
    return {
      server,
      tool,
      type: "description-semantic-drift",
      severity: similarity < 0.4 ? "critical" : "high",
      message: `Tool "${tool}" description semantically drifted (similarity: ${(similarity * 100).toFixed(1)}%)`,
      details: {
        before,
        after,
        similarity,
        threshold,
      },
    };
  }

  return null;
}

// ── Batch Analysis ──────────────────────────────────────────

export function analyzeDescriptionChanges(
  findings: DiffFinding[],
  threshold = DEFAULT_THRESHOLD
): DiffFinding[] {
  const semanticFindings: DiffFinding[] = [];

  for (const f of findings) {
    if (f.type === "description-changed" && f.details?.before && f.details?.after) {
      const drift = detectSemanticDrift(
        f.server,
        f.tool,
        f.details.before,
        f.details.after,
        threshold
      );
      if (drift) {
        semanticFindings.push(drift);
      }
    }
  }

  return semanticFindings;
}
