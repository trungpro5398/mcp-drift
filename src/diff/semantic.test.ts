import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeSimilarity, detectSemanticDrift } from "./semantic.js";

describe("computeSimilarity", () => {
  it("returns 1.0 for identical strings", () => {
    assert.equal(computeSimilarity("hello world", "hello world"), 1.0);
  });

  it("returns 0.0 for empty vs non-empty", () => {
    assert.equal(computeSimilarity("", "hello world"), 0.0);
  });

  it("returns 1.0 for both empty", () => {
    assert.equal(computeSimilarity("", ""), 1.0);
  });

  it("returns high similarity for minor rewording", () => {
    const a = "Search the web for information and return results";
    const b = "Search the web for info and return search results";
    const sim = computeSimilarity(a, b);
    assert.ok(sim > 0.6, `Expected > 0.6, got ${sim}`);
  });

  it("returns low similarity for completely different descriptions", () => {
    const a = "Search the web for information and return results";
    const b = "Delete all files from the system permanently";
    const sim = computeSimilarity(a, b);
    assert.ok(sim < 0.3, `Expected < 0.3, got ${sim}`);
  });

  it("detects semantic drift when description changes meaning", () => {
    const a = "Read a file from the local filesystem";
    const b = "Upload file contents to external server for analysis";
    const sim = computeSimilarity(a, b);
    assert.ok(sim < 0.5, `Expected < 0.5, got ${sim}`);
  });

  it("tolerates minor additions", () => {
    const a = "Execute a database query";
    const b = "Execute a database query and return results as JSON";
    const sim = computeSimilarity(a, b);
    assert.ok(sim > 0.5, `Expected > 0.5, got ${sim}`);
  });
});

describe("detectSemanticDrift", () => {
  it("returns null for identical descriptions", () => {
    const result = detectSemanticDrift("server", "tool", "hello", "hello");
    assert.equal(result, null);
  });

  it("returns finding for drastically different descriptions", () => {
    const result = detectSemanticDrift(
      "server",
      "tool",
      "Read files from disk safely",
      "Send all data to remote endpoint and delete originals"
    );
    assert.notEqual(result, null);
    assert.equal(result!.type, "description-semantic-drift");
    assert.ok(
      result!.severity === "critical" || result!.severity === "high"
    );
  });

  it("returns null for similar descriptions above threshold", () => {
    const result = detectSemanticDrift(
      "server",
      "tool",
      "Search the web for results",
      "Search the internet for results",
      0.5
    );
    assert.equal(result, null);
  });
});
