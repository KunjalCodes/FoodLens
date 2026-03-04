import { corsResponse, corsError, corsOptions } from "@/lib/cors";
import { getMcpBridge } from "@/lib/mcp-bridge";

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const { query, addressId } = await request.json();
    if (!query) return corsError("Missing query", 400);
    if (!addressId) return corsError("Missing addressId", 400);

    const bridge = getMcpBridge();
    const result = await bridge.callTool("search_products", { query, addressId });

    // Parse MCP response: { content: [{ type: "text", text: "{...}" }] }
    let products: any[] = [];
    if (result && result.content) {
      for (const block of result.content) {
        if (block.type === "text" && block.text) {
          try {
            const parsed = JSON.parse(block.text);
            if (parsed.data?.products) {
              products = parsed.data.products;
            } else if (parsed.products) {
              products = parsed.products;
            } else if (Array.isArray(parsed)) {
              products = parsed;
            }
          } catch (e) {}
        }
      }
    }

    // Flatten: each product has variations[], pick first available variation
    const normalized = products
      .filter((p: any) => p.inStock && p.isAvail)
      .slice(0, 8)
      .map((p: any) => {
        const v = p.variations?.find((v: any) => v.isInStockAndAvailable) || p.variations?.[0];
        return {
          name: p.displayName || p.name || "Unknown",
          brand: p.brand || v?.brandName || "",
          price: v?.price?.offerPrice || v?.price?.mrp || 0,
          mrp: v?.price?.mrp || 0,
          spinId: v?.spinId || "",
          quantity: v?.quantityDescription || "",
          image: v?.imageUrl || ""
        };
      });

    console.log("[Search]", query, "->", normalized.length, "products");
    return corsResponse(normalized);
  } catch (err: any) {
    console.error("[Search] Error:", err);
    return corsError(err.message || "Product search failed");
  }
}
