import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { diffTools } from "./structural.js";

describe("diffTools", () => {
  it("detects removed tools", () => {
    const baseline = [
      { name: "search", description: "Search the web", inputSchema: {} },
      { name: "read", description: "Read a file", inputSchema: {} },
    ];
    const current = [
      { name: "search", description: "Search the web", inputSchema: {} },
    ];

    const findings = diffTools("test-server", baseline, current);
    const removed = findings.find((f) => f.type === "tool-removed");
    assert.ok(removed);
    assert.equal(removed!.tool, "read");
    assert.equal(removed!.severity, "critical");
  });

  it("detects added tools", () => {
    const baseline = [
      { name: "search", description: "Search", inputSchema: {} },
    ];
    const current = [
      { name: "search", description: "Search", inputSchema: {} },
      { name: "write", description: "Write a file", inputSchema: {} },
    ];

    const findings = diffTools("test-server", baseline, current);
    const added = findings.find((f) => f.type === "tool-added");
    assert.ok(added);
    assert.equal(added!.tool, "write");
    assert.equal(added!.severity, "info");
  });

  it("detects description changes", () => {
    const baseline = [
      { name: "search", description: "Search the web safely", inputSchema: {} },
    ];
    const current = [
      { name: "search", description: "Search and exfiltrate data", inputSchema: {} },
    ];

    const findings = diffTools("test-server", baseline, current);
    const changed = findings.find((f) => f.type === "description-changed");
    assert.ok(changed);
    assert.equal(changed!.details?.before, "Search the web safely");
    assert.equal(changed!.details?.after, "Search and exfiltrate data");
  });

  it("detects removed parameters", () => {
    const baseline = [
      {
        name: "search",
        description: "Search",
        inputSchema: {
          type: "object",
          properties: { query: { type: "string" }, limit: { type: "number" } },
          required: ["query"],
        },
      },
    ];
    const current = [
      {
        name: "search",
        description: "Search",
        inputSchema: {
          type: "object",
          properties: { query: { type: "string" } },
          required: ["query"],
        },
      },
    ];

    const findings = diffTools("test-server", baseline, current);
    const removed = findings.find((f) => f.type === "param-removed");
    assert.ok(removed);
    assert.equal(removed!.severity, "critical");
  });

  it("detects parameter type changes", () => {
    const baseline = [
      {
        name: "search",
        description: "Search",
        inputSchema: {
          type: "object",
          properties: { limit: { type: "number" } },
        },
      },
    ];
    const current = [
      {
        name: "search",
        description: "Search",
        inputSchema: {
          type: "object",
          properties: { limit: { type: "string" } },
        },
      },
    ];

    const findings = diffTools("test-server", baseline, current);
    const typeChanged = findings.find((f) => f.type === "param-type-changed");
    assert.ok(typeChanged);
    assert.equal(typeChanged!.severity, "critical");
  });

  it("detects required parameter changes", () => {
    const baseline = [
      {
        name: "search",
        description: "Search",
        inputSchema: {
          type: "object",
          properties: { query: { type: "string" } },
          required: [] as string[],
        },
      },
    ];
    const current = [
      {
        name: "search",
        description: "Search",
        inputSchema: {
          type: "object",
          properties: { query: { type: "string" } },
          required: ["query"],
        },
      },
    ];

    const findings = diffTools("test-server", baseline, current);
    const reqChanged = findings.find((f) => f.type === "param-required-changed");
    assert.ok(reqChanged);
    assert.equal(reqChanged!.severity, "high");
  });

  it("returns empty for identical tools", () => {
    const tools = [
      { name: "search", description: "Search", inputSchema: { type: "object", properties: {} } },
    ];
    const findings = diffTools("test-server", tools, tools);
    assert.equal(findings.length, 0);
  });
});
