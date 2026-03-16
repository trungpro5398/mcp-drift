import { spawn, type ChildProcess } from "node:child_process";
import type { ToolDefinition, ServerConfig } from "./types.js";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: number;
  result?: { tools?: ToolDefinition[] };
  error?: { code: number; message: string };
}

export async function fetchTools(
  config: ServerConfig,
  timeout = 15000
): Promise<{ tools: ToolDefinition[]; error?: string }> {
  if (config.transport !== "stdio") {
    return { tools: [], error: `Transport "${config.transport}" not supported for live connection` };
  }

  if (!config.command) {
    return { tools: [], error: "No command specified" };
  }

  let proc: ChildProcess | null = null;

  try {
    const tools = await new Promise<ToolDefinition[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timeout after ${timeout}ms`));
      }, timeout);

      proc = spawn(config.command!, config.args ?? [], {
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env, ...config.env },
      });

      let stdout = "";
      let stderr = "";

      proc.stdout!.on("data", (chunk: Buffer) => {
        stdout += chunk.toString();
      });

      proc.stderr!.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      proc.on("error", (err) => {
        clearTimeout(timer);
        reject(new Error(`Failed to spawn: ${err.message}`));
      });

      // Send initialize
      const initReq: JsonRpcRequest = {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "mcp-drift", version: "1.0.0" },
        },
      };
      proc.stdin!.write(JSON.stringify(initReq) + "\n");

      // Send initialized notification
      const initializedNotif: JsonRpcNotification = {
        jsonrpc: "2.0",
        method: "notifications/initialized",
      };
      proc.stdin!.write(JSON.stringify(initializedNotif) + "\n");

      // Send tools/list
      const toolsReq: JsonRpcRequest = {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
        params: {},
      };
      proc.stdin!.write(JSON.stringify(toolsReq) + "\n");

      // Parse responses
      const checkResponse = () => {
        const lines = stdout.split("\n").filter((l) => l.trim());
        for (const line of lines) {
          try {
            const resp: JsonRpcResponse = JSON.parse(line);
            if (resp.id === 2) {
              clearTimeout(timer);
              if (resp.error) {
                reject(new Error(resp.error.message));
              } else {
                resolve(resp.result?.tools ?? []);
              }
              return;
            }
          } catch {
            // not valid JSON yet, keep reading
          }
        }
      };

      proc.stdout!.on("data", () => checkResponse());

      // Also check on close
      proc.on("close", () => {
        clearTimeout(timer);
        checkResponse();
        reject(new Error(stderr || "Process exited before responding"));
      });
    });

    return { tools };
  } catch (err) {
    return { tools: [], error: (err as Error).message };
  } finally {
    if (proc) {
      (proc as ChildProcess).kill("SIGTERM");
    }
  }
}
