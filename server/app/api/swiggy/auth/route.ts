import { corsResponse, corsOptions } from "@/lib/cors";
import { getMcpBridge } from "@/lib/mcp-bridge";

export async function OPTIONS() {
  return corsOptions();
}

export async function GET() {
  const bridge = getMcpBridge();
  if (bridge.isConnected) {
    return corsResponse({ authenticated: true });
  }
  try {
    await bridge.start();
    return corsResponse({ authenticated: true });
  } catch {
    return corsResponse({ authenticated: false, message: "Run: npx mcp-remote https://mcp.swiggy.com/im" });
  }
}
