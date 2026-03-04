import { corsResponse, corsError } from "@/lib/cors";
import { getMcpBridge } from "@/lib/mcp-bridge";

export async function GET(request: Request) {
  try {
    const bridge = getMcpBridge();
    const addr = await bridge.callTool("get_addresses", {});
    
    // Parse address ID
    let addressId = "";
    try {
      const txt = addr.content[0].text;
      const parsed = JSON.parse(txt);
      addressId = parsed.data.addresses[0].id;
    } catch {}

    // Search with real address
    const search = await bridge.callTool("search_products", { query: "tomato", addressId });

    return corsResponse({ raw_search: search });
  } catch (err: any) {
    return corsError(err.message);
  }
}
