// ═══════════════════════════════════════════════════════════════
// FoodLens v3 — Background Service Worker
// Thin client: all logic on local Next.js server (localhost:3000)
// Server handles: Groq (ingredients) + Swiggy MCP (via mcp-remote)
// ═══════════════════════════════════════════════════════════════

var SERVER = "http://localhost:3000";

chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  handleMessage(request)
    .then(function(result) { sendResponse({ success: true, data: result }); })
    .catch(function(err) {
      console.error("FoodLens:", err);
      sendResponse({ success: false, error: err.message });
    });
  return true;
});

async function handleMessage(request) {
  switch (request.action) {
    case "extractIngredients":
      return serverPost("/api/ingredients", { transcript: request.transcript });

    case "checkAuth":
      return serverGet("/api/swiggy/status");

    case "startAuth":
      return serverGet("/api/swiggy/auth");

    case "loginSwiggy":
      return serverGet("/api/swiggy/auth");

    case "getAddresses":
      return serverGet("/api/swiggy/addresses");

    case "searchProduct":
      return serverPost("/api/swiggy/search", {
        query: request.query,
        addressId: request.addressId
      });

    case "addToCart":
      return serverPost("/api/swiggy/cart", {
        items: request.items,
        addressId: request.addressId
      });

    case "getCart":
      return serverGet("/api/swiggy/cart");

    default:
      throw new Error("Unknown action: " + request.action);
  }
}

async function serverGet(path) {
  var res = await fetch(SERVER + path, {
    headers: { "Accept": "application/json" }
  });
  if (!res.ok) {
    var errText = await res.text();
    try { throw new Error(JSON.parse(errText).error || "Server error: " + res.status); }
    catch (e) { if (e.message.indexOf("Server error") === -1) throw e; throw new Error("Server error " + res.status); }
  }
  return res.json();
}

async function serverPost(path, body) {
  var res = await fetch(SERVER + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    var errText = await res.text();
    try { throw new Error(JSON.parse(errText).error || "Server error: " + res.status); }
    catch (e) { if (e.message.indexOf("Server error") === -1) throw e; throw new Error("Server error " + res.status); }
  }
  return res.json();
}

console.log("FoodLens v3 ready. Server:", SERVER);
