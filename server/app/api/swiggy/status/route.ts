import { corsResponse, corsError, corsOptions } from "@/lib/cors";
import { getMcpBridge } from "@/lib/mcp-bridge";

export async function OPTIONS() {
  return corsOptions();
}

export async function GET() {
  try {
    const bridge = getMcpBridge();
    if (bridge.isConnected) {
      return corsResponse({ authenticated: true, status: "connected" });
    }
    try {
      await bridge.start();
      return corsResponse({ authenticated: true, status: "connected" });
    } catch (err: any) {
      const msg = err.message || "";
      if (msg.includes("exited") || msg.includes("timeout")) {
        return corsResponse({ authenticated: false, status: "needs_auth", message: "Run: npx mcp-remote https://mcp.swiggy.com/im" });
      }
      return corsResponse({ authenticated: false, status: "error", message: msg });
    }
  } catch (err: any) {
    return corsError(err.message);
  }
}
