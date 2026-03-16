import type { ServerConfig, ServerSnapshot, ToolDefinition } from "../utils/types.js";
import { fetchTools } from "../utils/mcp-client.js";
import { hashTools } from "../utils/hash.js";

export interface CaptureResult {
  snapshot: ServerSnapshot;
  error?: string;
}

export async function captureServer(
  name: string,
  config: ServerConfig,
  options: { timeout?: number; noConnect?: boolean } = {}
): Promise<CaptureResult> {
  const serverConfig: ServerConfig = {
    ...config,
    name,
    transport: config.transport ?? (config.command ? "stdio" : "streamable-http"),
  };

  if (options.noConnect || serverConfig.transport !== "stdio") {
    return {
      snapshot: {
        name,
        config: serverConfig,
        tools: [],
        hash: hashTools([]),
      },
      error: options.noConnect
        ? "Skipped (--no-connect)"
        : `Transport "${serverConfig.transport}" — live connection not supported yet`,
    };
  }

  const { tools, error } = await fetchTools(serverConfig, options.timeout);

  return {
    snapshot: {
      name,
      config: serverConfig,
      tools: normalizeTool(tools),
      hash: hashTools(tools),
    },
    error,
  };
}

function normalizeTool(tools: ToolDefinition[]): ToolDefinition[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description ?? "",
    inputSchema: t.inputSchema ?? {},
  }));
}
