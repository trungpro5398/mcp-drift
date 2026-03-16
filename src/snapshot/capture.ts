import type { ServerConfig, ServerSnapshot, ToolDefinition } from "../utils/types.js";
import { fetchTools } from "../utils/mcp-client.js";
import { fetchToolsHTTP } from "../utils/http-client.js";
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

  if (options.noConnect) {
    return {
      snapshot: {
        name,
        config: serverConfig,
        tools: [],
        hash: hashTools([]),
      },
      error: "Skipped (--no-connect)",
    };
  }

  let tools: ToolDefinition[] = [];
  let error: string | undefined;

  if (serverConfig.transport === "stdio") {
    const result = await fetchTools(serverConfig, options.timeout);
    tools = result.tools;
    error = result.error;
  } else if (serverConfig.transport === "streamable-http" || serverConfig.transport === "sse") {
    const result = await fetchToolsHTTP(serverConfig, options.timeout);
    tools = result.tools;
    error = result.error;
  } else {
    error = `Unknown transport: ${serverConfig.transport}`;
  }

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
