import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir, platform } from "node:os";
import type { McpConfigFile, ServerConfig } from "../utils/types.js";

export async function discoverConfigs(): Promise<McpConfigFile[]> {
  const configs: McpConfigFile[] = [];

  const loaders = [loadClaudeDesktop, loadCursor, loadVSCode, loadWindsurf, loadZed];
  const results = await Promise.allSettled(loaders.map((fn) => fn()));

  for (const result of results) {
    if (result.status === "fulfilled" && result.value) {
      configs.push(result.value);
    }
  }

  return configs;
}

async function loadClaudeDesktop(): Promise<McpConfigFile | null> {
  const os = platform();
  let configPath: string;
  if (os === "darwin") {
    configPath = join(homedir(), "Library", "Application Support", "Claude", "claude_desktop_config.json");
  } else if (os === "win32") {
    configPath = join(process.env.APPDATA ?? "", "Claude", "claude_desktop_config.json");
  } else {
    configPath = join(homedir(), ".config", "claude", "claude_desktop_config.json");
  }

  return loadConfigFile(configPath, "claude-desktop");
}

async function loadCursor(): Promise<McpConfigFile | null> {
  const configPath = join(homedir(), ".cursor", "mcp.json");
  return loadConfigFile(configPath, "cursor");
}

async function loadVSCode(): Promise<McpConfigFile | null> {
  const configPath = join(homedir(), ".vscode", "mcp.json");
  return loadConfigFile(configPath, "vscode");
}

async function loadWindsurf(): Promise<McpConfigFile | null> {
  const configPath = join(homedir(), ".codeium", "windsurf", "mcp_config.json");
  return loadConfigFile(configPath, "windsurf");
}

async function loadZed(): Promise<McpConfigFile | null> {
  const os = platform();
  const configPath = os === "darwin"
    ? join(homedir(), ".config", "zed", "settings.json")
    : join(homedir(), ".config", "zed", "settings.json");
  return loadConfigFile(configPath, "zed");
}

async function loadConfigFile(
  path: string,
  source: string
): Promise<McpConfigFile | null> {
  try {
    const raw = await readFile(path, "utf-8");
    // Strip JSONC comments (only outside strings)
    const cleaned = stripJsonComments(raw);
    const parsed = JSON.parse(cleaned);

    const servers: Record<string, ServerConfig> = {};
    const mcpServers = parsed.mcpServers ?? parsed.mcp?.servers ?? parsed.servers ?? {};

    for (const [name, config] of Object.entries(mcpServers)) {
      const c = config as Record<string, unknown>;
      servers[name] = {
        name,
        command: c.command as string | undefined,
        args: c.args as string[] | undefined,
        env: c.env as Record<string, string> | undefined,
        url: c.url as string | undefined,
        transport: (c.transport as ServerConfig["transport"]) ??
          (c.command ? "stdio" : "streamable-http"),
      };
    }

    if (Object.keys(servers).length === 0) return null;

    return { source, path, servers };
  } catch {
    return null;
  }
}

export async function loadConfigFromFile(path: string): Promise<McpConfigFile | null> {
  return loadConfigFile(path, "file");
}

function stripJsonComments(text: string): string {
  let result = "";
  let inString = false;
  let escape = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (escape) {
      result += ch;
      escape = false;
      continue;
    }

    if (inString) {
      if (ch === "\\") escape = true;
      if (ch === '"') inString = false;
      result += ch;
      continue;
    }

    // Line comment
    if (ch === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      result += "\n";
      continue;
    }

    // Block comment
    if (ch === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i++; // skip closing /
      continue;
    }

    if (ch === '"') inString = true;
    result += ch;
  }

  return result;
}
