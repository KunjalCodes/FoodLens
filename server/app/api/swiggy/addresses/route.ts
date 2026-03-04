import { corsResponse, corsError, corsOptions } from "@/lib/cors";
import { getMcpBridge } from "@/lib/mcp-bridge";

export async function OPTIONS() {
  return corsOptions();
}

export async function GET() {
  try {
    const bridge = getMcpBridge();
    const result = await bridge.callTool("get_addresses", {});

    let addresses: any[] = [];
    if (result && result.content) {
      for (const block of result.content) {
        if (block.type === "text" && block.text) {
          try {
            const parsed = JSON.parse(block.text);
            if (parsed.data?.addresses) {
              addresses = parsed.data.addresses;
            } else if (parsed.addresses) {
              addresses = parsed.addresses;
            } else if (Array.isArray(parsed)) {
              addresses = parsed;
            }
          } catch (e) {}
        }
      }
    }

    console.log("[Addresses] Found", addresses.length);
    return corsResponse(addresses);
  } catch (err: any) {
    console.error("[Addresses] Error:", err);
    return corsError(err.message || "Failed to get addresses");
  }
}
