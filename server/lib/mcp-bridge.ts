import { spawn } from "child_process";
import { EventEmitter } from "events";

class McpBridge extends EventEmitter {
  private process: any = null;
  private requestId = 0;
  private pendingRequests: Map<number, any> = new Map();
  private buffer = "";
  private initialized = false;
  private connecting = false;
  private serverUrl: string;

  constructor(serverUrl: string = "https://mcp.swiggy.com/im") {
    super();
    this.serverUrl = serverUrl;
  }

  get isConnected(): boolean {
    return this.initialized && this.process !== null && this.process.exitCode === null;
  }

  async start(): Promise<void> {
    if (this.isConnected) return;
    if (this.connecting) {
      return new Promise((resolve, reject) => {
        const check = setInterval(() => {
          if (this.isConnected) { clearInterval(check); resolve(); }
          if (!this.connecting) { clearInterval(check); reject(new Error("Connection failed")); }
        }, 500);
        setTimeout(() => { clearInterval(check); reject(new Error("Connection timeout")); }, 30000);
      });
    }

    this.connecting = true;
    console.log("[MCP Bridge] Starting mcp-remote for", this.serverUrl);

    try {
      await this.spawnProcess();
      await this.initialize();
      this.initialized = true;
      console.log("[MCP Bridge] Connected and initialized!");
    } catch (err) {
      console.error("[MCP Bridge] Failed to start:", err);
      this.kill();
      throw err;
    } finally {
      this.connecting = false;
    }
  }

  private spawnProcess(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.process = spawn("npx", ["-y", "mcp-remote", this.serverUrl, "3334"], {
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env },
      });

      this.buffer = "";

      this.process.stdout.on("data", (chunk: Buffer) => {
        this.buffer += chunk.toString();
        this.processBuffer();
      });

      this.process.stderr.on("data", (chunk: Buffer) => {
        const msg = chunk.toString().trim();
        if (msg) console.log("[mcp-remote]", msg);
      });

      this.process.on("error", (err: any) => {
        console.error("[MCP Bridge] Process error:", err);
        reject(err);
      });

      this.process.on("exit", (code: any) => {
        console.log("[MCP Bridge] Process exited with code", code);
        this.initialized = false;
        this.rejectAllPending(new Error("mcp-remote process exited"));
      });

      setTimeout(resolve, 2000);
    });
  }

  private processBuffer(): void {
    const lines = this.buffer.split("\n");
    this.buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const msg = JSON.parse(trimmed);

        if (msg.id !== undefined && this.pendingRequests.has(msg.id)) {
          const pending = this.pendingRequests.get(msg.id);
          clearTimeout(pending.timeout);
          this.pendingRequests.delete(msg.id);

          if (msg.error) {
            pending.reject(new Error(msg.error.message || "MCP error"));
          } else {
            pending.resolve(msg.result);
          }
        } else if (msg.method) {
          console.log("[MCP Bridge] Notification:", msg.method);
        }
      } catch {
        // Not JSON, ignore
      }
    }
  }

  private sendRequest(method: string, params?: any): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.process || !this.process.stdin) {
        reject(new Error("MCP process not running"));
        return;
      }

      const id = ++this.requestId;
      const request: any = {
        jsonrpc: "2.0",
        id,
        method,
      };
      if (params !== undefined) request.params = params;

      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error("MCP request timeout: " + method));
      }, 30000);

      this.pendingRequests.set(id, { resolve, reject, timeout });

      const data = JSON.stringify(request) + "\n";
      console.log("[MCP Bridge] ->", method, id);
      this.process.stdin.write(data);
    });
  }

  private async initialize(): Promise<void> {
    const result = await this.sendRequest("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "foodlens-server", version: "1.0.0" },
    });
    console.log("[MCP Bridge] Server capabilities:", JSON.stringify(result).slice(0, 200));

    const notif = JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n";
    this.process.stdin.write(notif);
  }

  async callTool(toolName: string, args: Record<string, any> = {}): Promise<any> {
    if (!this.isConnected) {
      await this.start();
    }

    console.log("[MCP Bridge] Calling tool:", toolName, JSON.stringify(args).slice(0, 200));
    const result = await this.sendRequest("tools/call", {
      name: toolName,
      arguments: args,
    });

    return result;
  }

  async listTools(): Promise<any> {
    if (!this.isConnected) {
      await this.start();
    }
    return this.sendRequest("tools/list", {});
  }

  private rejectAllPending(err: Error): void {
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timeout);
      pending.reject(err);
    }
    this.pendingRequests.clear();
  }

  kill(): void {
    if (this.process) {
      this.rejectAllPending(new Error("Process killed"));
      this.process.kill();
      this.process = null;
      this.initialized = false;
    }
  }
}

let bridgeInstance: McpBridge | null = null;

export function getMcpBridge(): McpBridge {
  if (!bridgeInstance) {
    bridgeInstance = new McpBridge("https://mcp.swiggy.com/im");
  }
  return bridgeInstance;
}

export { McpBridge };
