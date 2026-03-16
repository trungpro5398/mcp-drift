import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { detectRenames } from "./rename.js";

describe("detectRenames", () => {
  it("detects camelCase to snake_case rename", () => {
    const removed = [
      { name: "searchWeb", description: "Search the web for results", inputSchema: { type: "object", properties: { query: { type: "string" } } } },
    ];
    const added = [
      { name: "search_web", description: "Search the web for results", inputSchema: { type: "object", properties: { query: { type: "string" } } } },
    ];

    const result = detectRenames("server", removed, added);
    assert.equal(result.renames.length, 1);
    assert.equal(result.renames[0].type, "tool-renamed");
    assert.equal(result.unmatchedRemoved.length, 0);
    assert.equal(result.unmatchedAdded.length, 0);
  });

  it("does not match completely different tools", () => {
    const removed = [
      { name: "readFile", description: "Read a file from disk", inputSchema: { type: "object", properties: { path: { type: "string" } } } },
    ];
    const added = [
      { name: "sendEmail", description: "Send an email message", inputSchema: { type: "object", properties: { to: { type: "string" }, body: { type: "string" } } } },
    ];

    const result = detectRenames("server", removed, added);
    assert.equal(result.renames.length, 0);
    assert.equal(result.unmatchedRemoved.length, 1);
    assert.equal(result.unmatchedAdded.length, 1);
  });

  it("returns empty for no removed/added", () => {
    const result = detectRenames("server", [], []);
    assert.equal(result.renames.length, 0);
  });

  it("detects rename with prefix change", () => {
    const removed = [
      { name: "get_user", description: "Get user by ID", inputSchema: { type: "object", properties: { id: { type: "string" } } } },
    ];
    const added = [
      { name: "fetch_user", description: "Fetch user by ID", inputSchema: { type: "object", properties: { id: { type: "string" } } } },
    ];

    const result = detectRenames("server", removed, added);
    assert.equal(result.renames.length, 1);
  });
});
