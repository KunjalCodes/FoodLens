import { corsResponse, corsError, corsOptions } from "@/lib/cors";
import { getMcpBridge } from "@/lib/mcp-bridge";

export async function OPTIONS() {
  return corsOptions();
}

export async function GET() {
  try {
    const bridge = getMcpBridge();
    const result = await bridge.callTool("get_cart", {});

    // Parse MCP response
    if (result && result.content) {
      for (const block of result.content) {
        if (block.type === "text" && block.text) {
          try { return corsResponse(JSON.parse(block.text)); } catch {}
        }
      }
    }
    return corsResponse(result);
  } catch (err: any) {
    console.error("[Cart GET] Error:", err);
    return corsError(err.message || "Failed to get cart");
  }
}

export async function POST(request: Request) {
  try {
    const { items, addressId } = await request.json();
    if (!items || !Array.isArray(items)) return corsError("Missing items array", 400);
    if (!addressId) return corsError("Missing addressId", 400);

    const bridge = getMcpBridge();
    const result = await bridge.callTool("update_cart", {
      items,
      selectedAddressId: addressId,
    });

    // Parse MCP response
    if (result && result.content) {
      for (const block of result.content) {
        if (block.type === "text" && block.text) {
          try { return corsResponse(JSON.parse(block.text)); } catch {}
        }
      }
    }
    return corsResponse({ success: true });
  } catch (err: any) {
    console.error("[Cart POST] Error:", err);
    return corsError(err.message || "Failed to update cart");
  }
}
