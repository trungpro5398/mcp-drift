import type { ToolDefinition, ServerConfig } from "./types.js";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params?: Record<string, unknown>;
}

export async function fetchToolsHTTP(
  config: ServerConfig,
  timeout = 15000
): Promise<{ tools: ToolDefinition[]; error?: string }> {
  if (!config.url) {
    return { tools: [], error: "No URL specified" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    // Initialize
    const initReq: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "mcp-drift", version: "2.0.0" },
      },
    };

    const initResp = await fetch(config.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(initReq),
      signal: controller.signal,
    });

    if (!initResp.ok) {
      return { tools: [], error: `HTTP ${initResp.status}: ${initResp.statusText}` };
    }

    // Parse session ID from response
    const sessionId = initResp.headers.get("mcp-session-id");
    const initBody = await parseResponse(initResp);

    // Send initialized notification
    await fetch(config.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sessionId ? { "mcp-session-id": sessionId } : {}),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/initialized",
      }),
      signal: controller.signal,
    });

    // Fetch tools/list
    const toolsReq: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    };

    const toolsResp = await fetch(config.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...(sessionId ? { "mcp-session-id": sessionId } : {}),
      },
      body: JSON.stringify(toolsReq),
      signal: controller.signal,
    });

    if (!toolsResp.ok) {
      return { tools: [], error: `tools/list HTTP ${toolsResp.status}` };
    }

    const toolsBody = await parseResponse(toolsResp);

    if (toolsBody?.error) {
      return { tools: [], error: toolsBody.error.message };
    }

    return { tools: toolsBody?.result?.tools ?? [] };
  } catch (err) {
    const msg = (err as Error).name === "AbortError"
      ? `Timeout after ${timeout}ms`
      : (err as Error).message;
    return { tools: [], error: msg };
  } finally {
    clearTimeout(timer);
  }
}

async function parseResponse(resp: Response): Promise<any> {
  const contentType = resp.headers.get("content-type") ?? "";

  // SSE response
  if (contentType.includes("text/event-stream")) {
    const text = await resp.text();
    const lines = text.split("\n");
    for (const line of lines) {
      if (line.startsWith("data: ")) {
        try {
          return JSON.parse(line.slice(6));
        } catch {
          continue;
        }
      }
    }
    return null;
  }

  // JSON response
  return resp.json();
}
