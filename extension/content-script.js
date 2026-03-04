// ═══════════════════════════════════════════════════════════════
// FoodLens v3 — YouTube Content Script
// ═══════════════════════════════════════════════════════════════

(function () {
  "use strict";

  let panel = null;
  let currentVideoId = null;
  let selectedAddress = null;
  let extractedData = null;
  let matchedProducts = {};

  const CAT = {
    dairy:      { icon: "🥛", color: "#60A5FA" },
    vegetables: { icon: "🥬", color: "#34D399" },
    fruits:     { icon: "🍎", color: "#F87171" },
    spices:     { icon: "🌶️", color: "#FBBF24" },
    grains:     { icon: "🌾", color: "#D4A574" },
    protein:    { icon: "🍗", color: "#FB923C" },
    oils:       { icon: "🫒", color: "#A3E635" },
    pantry:     { icon: "🏪", color: "#C084FC" },
    condiments: { icon: "🫙", color: "#F472B6" },
    other:      { icon: "📦", color: "#94A3B8" }
  };

  let lastUrl = location.href;
  const urlObserver = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      const vid = getVideoId();
      if (vid && vid !== currentVideoId) {
        currentVideoId = vid;
        extractedData = null;
        matchedProducts = {};
        if (panel) { panel.remove(); panel = null; }
        setTimeout(injectButton, 2000);
      }
    }
  });
  urlObserver.observe(document.body, { childList: true, subtree: true });

  function getVideoId() {
    const params = new URLSearchParams(window.location.search);
    return params.get("v");
  }

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function sendMessage(msg) {
    if (!chrome.runtime?.id) { location.reload(); return Promise.reject(new Error("Reloading...")); }
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(msg, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else if (response?.success) {
          resolve(response.data);
        } else {
          reject(new Error(response?.error || "Unknown error"));
        }
      });
    });
  }

  // ─── Transcript Extraction ────────────────────────────────
  async function getTranscript() {
    const transcriptText = await tryTranscriptPanel();
    if (transcriptText && transcriptText.length > 50) return transcriptText;

    const captionText = await tryCaptionsAPI();
    if (captionText && captionText.length > 50) return captionText;

    const desc = getDescription();
    if (desc && desc.length > 50) return desc;

    const title = document.querySelector("h1.ytd-watch-metadata yt-formatted-string");
    return title ? "Recipe: " + title.textContent.trim() : null;
  }

  async function tryTranscriptPanel() {
    try {
      const buttons = document.querySelectorAll("button, ytd-button-renderer");
      let transcriptBtn = null;
      for (const btn of buttons) {
        const text = btn.textContent?.toLowerCase() || "";
        const ariaLabel = btn.getAttribute("aria-label")?.toLowerCase() || "";
        if (text.includes("show transcript") || ariaLabel.includes("show transcript")) {
          transcriptBtn = btn;
          break;
        }
      }
      if (!transcriptBtn) {
        const moreBtn = document.querySelector('#actions ytd-menu-renderer button[aria-label="More actions"], ytd-menu-renderer.ytd-watch-metadata button');
        if (moreBtn) {
          moreBtn.click();
          await sleep(800);
          const menuItems = document.querySelectorAll("tp-yt-paper-listbox ytd-menu-service-item-renderer, ytd-menu-popup-renderer ytd-menu-service-item-renderer");
          for (const item of menuItems) {
            if (item.textContent.toLowerCase().includes("transcript")) {
              item.click();
              await sleep(1500);
              break;
            }
          }
        }
      } else {
        transcriptBtn.click();
        await sleep(1500);
      }
      const segments = document.querySelectorAll("ytd-transcript-segment-renderer .segment-text, yt-formatted-string.segment-text, ytd-transcript-segment-list-renderer .segment-text");
      if (segments.length > 0) {
        const text = Array.from(segments).map(s => s.textContent.trim()).join(" ");
        const closeBtn = document.querySelector("ytd-engagement-panel-section-list-renderer button[aria-label='Close']");
        if (closeBtn) closeBtn.click();
        return text;
      }
    } catch (e) {
      console.log("FoodLens: Transcript panel method failed:", e);
    }
    return null;
  }

  async function tryCaptionsAPI() {
    try {
      const scripts = document.querySelectorAll("script");
      for (const script of scripts) {
        const text = script.textContent;
        if (text.includes("captionTracks")) {
          const match = text.match(/"captionTracks":\s*(\[.*?\])/);
          if (match) {
            const tracks = JSON.parse(match[1]);
            if (tracks.length > 0) {
              const track = tracks.find(t => t.languageCode === "en" || t.languageCode?.startsWith("en")) || tracks[0];
              if (track?.baseUrl) {
                const res = await fetch(track.baseUrl + "&fmt=srv3");
                const xml = await res.text();
                const parser = new DOMParser();
                const doc = parser.parseFromString(xml, "text/xml");
                const textNodes = doc.querySelectorAll("text");
                return Array.from(textNodes).map(n => n.textContent.replace(/&#39;/g, "'").replace(/&amp;/g, "&")).join(" ");
              }
            }
          }
        }
      }
    } catch (e) {
      console.log("FoodLens: Captions API method failed:", e);
    }
    return null;
  }

  function getDescription() {
    const desc = document.querySelector("ytd-text-inline-expander #plain-snippet-text, #description-text .content, ytd-structured-description-content-renderer #plain-snippet-text");
    return desc ? desc.textContent.trim() : null;
  }

  // ─── Inject Button ────────────────────────────────────────
  function injectButton() {
    const existing = document.getElementById("foodlens-fab");
    if (existing) existing.remove();

    const title = (document.title || "").toLowerCase();
    const isRecipe = /recipe|cook|masala|biryani|curry|food|kitchen|chef|dish|paneer|chicken|dal|rice|roti|dosa|sambar|chutney|pulao|tikka|kebab|naan|paratha|thali/i.test(title);

    const fab = document.createElement("div");
    fab.id = "foodlens-fab";
    fab.className = isRecipe ? "foodlens-fab foodlens-fab--glow" : "foodlens-fab";
    fab.innerHTML = '<span class="foodlens-fab__icon">🍳</span><span class="foodlens-fab__label">FoodLens</span>';
    fab.addEventListener("click", togglePanel);
    document.body.appendChild(fab);
  }

  function togglePanel() {
    if (panel) { panel.remove(); panel = null; return; }
    createPanel();
  }

  function createPanel() {
    panel = document.createElement("div");
    panel.id = "foodlens-panel";
    panel.innerHTML = `
      <div class="fl-panel">
        <div class="fl-header">
          <div class="fl-header__left">
            <span class="fl-header__icon">🍳</span>
            <div>
              <div class="fl-header__title">FoodLens <span class="fl-header__v">v3</span></div>
              <div class="fl-header__sub">Recipe → Swiggy Cart</div>
            </div>
          </div>
          <button class="fl-close" id="fl-close">✕</button>
        </div>
        <div class="fl-body" id="fl-body">
          <div class="fl-welcome">
            <div class="fl-welcome__emoji">🎬</div>
            <h3>Ready to Extract</h3>
            <p>Extract ingredients from this video and find them on Swiggy Instamart.</p>
            <button class="fl-btn fl-btn--primary" id="fl-start">
              <span>🚀</span> Extract Ingredients
            </button>
            <div class="fl-divider"></div>
            <p class="fl-note">Or paste recipe text manually:</p>
            <textarea id="fl-manual" class="fl-textarea" rows="4" placeholder="Paste recipe or ingredient list here..."></textarea>
            <button class="fl-btn fl-btn--secondary" id="fl-manual-go">Extract from Text</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(panel);

    document.getElementById("fl-close").addEventListener("click", () => { panel.remove(); panel = null; });
    document.getElementById("fl-start").addEventListener("click", () => startExtraction(null));
    document.getElementById("fl-manual-go").addEventListener("click", () => {
      const text = document.getElementById("fl-manual").value;
      if (text.trim().length > 10) startExtraction(text);
    });
  }

  // ─── Extraction ───────────────────────────────────────────
  async function startExtraction(manualText) {
    const body = document.getElementById("fl-body");
    body.innerHTML = renderLoading("Extracting transcript...", "This may take a few seconds");

    let transcript = manualText || await getTranscript();

    if (!transcript || transcript.length < 20) {
      body.innerHTML = renderError("Could not extract transcript", "Try pasting the recipe text manually.");
      body.innerHTML += '<textarea id="fl-manual-retry" class="fl-textarea" rows="4" placeholder="Paste recipe text here..." style="margin:12px 16px"></textarea><button class="fl-btn fl-btn--primary" id="fl-retry-go" style="margin:12px 16px">Extract from Text</button>';
      document.getElementById("fl-retry-go")?.addEventListener("click", () => {
        const text = document.getElementById("fl-manual-retry")?.value;
        if (text?.trim().length > 10) startExtraction(text);
      });
      return;
    }

    body.innerHTML = renderLoading("AI is analyzing recipe...", "Processing with Groq AI");

    try {
      extractedData = await sendMessage({ action: "extractIngredients", transcript: transcript.substring(0, 8000) });
    } catch (err) {
      body.innerHTML = renderError("Extraction failed", err.message);
      return;
    }

    renderIngredients();
  }

  // ─── Ingredients List ─────────────────────────────────────
  function renderIngredients() {
    const body = document.getElementById("fl-body");
    const { recipe_name, ingredients } = extractedData;

    const categoryGroups = {};
    ingredients.forEach(ing => {
      const cat = ing.category || "other";
      if (!categoryGroups[cat]) categoryGroups[cat] = [];
      categoryGroups[cat].push(ing);
    });

    let html = '<div class="fl-section"><div class="fl-recipe-name">' + (recipe_name || "Recipe") + '</div><div class="fl-count">' + ingredients.length + ' ingredients found</div><div class="fl-categories">';
    Object.entries(categoryGroups).forEach(([cat, items]) => {
      const c = CAT[cat] || CAT.other;
      html += '<span class="fl-cat-badge" style="color:' + c.color + ';border-color:' + c.color + '30;background:' + c.color + '15">' + c.icon + ' ' + cat + ' (' + items.length + ')</span>';
    });
    html += '</div></div><div class="fl-ingredients">';

    ingredients.forEach((ing, i) => {
      const c = CAT[ing.category] || CAT.other;
      html += '<div class="fl-ingredient" data-idx="' + i + '"><div class="fl-ingredient__left"><span class="fl-ingredient__icon">' + c.icon + '</span><div><div class="fl-ingredient__name">' + ing.name + '</div><div class="fl-ingredient__qty">' + ing.quantity + '</div></div></div><div class="fl-ingredient__right">' + (ing.essential ? '<span class="fl-tag fl-tag--essential">essential</span>' : '<span class="fl-tag fl-tag--optional">optional</span>') + '</div></div>';
    });

    html += '</div><div class="fl-actions"><button class="fl-btn fl-btn--primary fl-btn--full" id="fl-find-swiggy">🛒 Find All on Swiggy Instamart</button></div>';
    body.innerHTML = html;
    document.getElementById("fl-find-swiggy").addEventListener("click", startSwiggyMatching);
  }

  // ─── Swiggy Matching (NEW v3 — uses server) ──────────────
  async function startSwiggyMatching() {
    const body = document.getElementById("fl-body");
    body.innerHTML = renderLoading("Connecting to Swiggy...", "Checking server connection");

    try {
      const status = await sendMessage({ action: "checkAuth" });

      if (!status.authenticated) {
        body.innerHTML =
          '<div class="fl-error">' +
            '<div class="fl-error__icon">🔐</div>' +
            '<h3>Swiggy Login Required</h3>' +
            '<p>Run this command in your terminal:</p>' +
          '</div>' +
          '<div style="background:#000;color:#0f0;padding:12px;border-radius:6px;font-family:monospace;font-size:12px;margin:8px 16px;word-break:break-all;cursor:pointer" id="fl-cmd" title="Click to copy">' +
            'npx mcp-remote https://mcp.swiggy.com/im' +
          '</div>' +
          '<div style="color:#888;font-size:11px;margin:0 16px 12px">Click command to copy. Login in browser, restart server, then retry.</div>' +
          '<button class="fl-btn fl-btn--primary fl-btn--full" id="fl-retry-auth" style="margin:0 16px">🔄 Retry Connection</button>' +
          '<button class="fl-btn fl-btn--secondary fl-btn--full" id="fl-back" style="margin:8px 16px">← Back</button>';

        document.getElementById("fl-cmd").addEventListener("click", function() {
          navigator.clipboard.writeText("npx mcp-remote https://mcp.swiggy.com/im");
          this.style.background = "#003300";
          this.textContent = "✓ Copied!";
          setTimeout(() => {
            document.getElementById("fl-cmd").style.background = "#000";
            document.getElementById("fl-cmd").textContent = "npx mcp-remote https://mcp.swiggy.com/im";
          }, 1500);
        });
        document.getElementById("fl-retry-auth").addEventListener("click", startSwiggyMatching);
        document.getElementById("fl-back").addEventListener("click", renderIngredients);
        return;
      }

      // Fetch addresses
      body.innerHTML = renderLoading("Connected!", "Fetching delivery addresses...");

      const rawAddresses = await sendMessage({ action: "getAddresses" });

      // Parse addresses from MCP response
      let addresses = [];
      if (rawAddresses && rawAddresses.content) {
        // MCP tool result format: { content: [{ type: "text", text: "..." }] }
        try {
          const textContent = rawAddresses.content.find(c => c.type === "text");
          if (textContent) {
            const parsed = JSON.parse(textContent.text);
            addresses = Array.isArray(parsed) ? parsed : (parsed.addresses || parsed.data?.addresses || []);
          }
        } catch (e) {
          console.log("FoodLens: Parsing MCP addresses:", e);
        }
      } else if (Array.isArray(rawAddresses)) {
        addresses = rawAddresses;
      } else if (rawAddresses?.addresses) {
        addresses = rawAddresses.addresses;
      } else if (rawAddresses?.data?.addresses) {
        addresses = rawAddresses.data.addresses;
      }

      addresses = addresses.map(a => ({
        id: a.id || a.addressId || a.address_id || "",
        addressLine: a.addressLine || a.address || a.formatted_address || a.annotation || a.address_line || JSON.stringify(a).substring(0, 100)
      }));

      if (!addresses || addresses.length === 0) {
        body.innerHTML = renderError("No addresses found", "Add a delivery address in the Swiggy app first.");
        return;
      }

      if (addresses.length === 1) {
        selectedAddress = addresses[0];
      } else {
        body.innerHTML = '<div class="fl-section"><h3 class="fl-section__title">Select Delivery Address</h3>' +
          addresses.map((addr, i) => '<div class="fl-address" data-idx="' + i + '" data-id="' + addr.id + '"><span class="fl-address__icon">📍</span><span class="fl-address__text">' + addr.addressLine + '</span></div>').join("") +
          '</div>';
        document.querySelectorAll(".fl-address").forEach(el => {
          el.addEventListener("click", () => {
            selectedAddress = addresses[parseInt(el.dataset.idx)];
            searchAllProducts();
          });
        });
        return;
      }
    } catch (err) {
      body.innerHTML = renderError("Server not running", "Start the server: cd ~/foodlens-server && npm run dev");
      body.innerHTML += '<button class="fl-btn fl-btn--primary fl-btn--full" id="fl-retry" style="margin:12px 16px">🔄 Retry</button>';
      document.getElementById("fl-retry")?.addEventListener("click", startSwiggyMatching);
      return;
    }

    await searchAllProducts();
  }

  // ─── Product Search ───────────────────────────────────────
  async function searchAllProducts() {
    const body = document.getElementById("fl-body");
    const ingredients = extractedData.ingredients;
    matchedProducts = {};

    for (let i = 0; i < ingredients.length; i++) {
      const ing = ingredients[i];
      const searchTerm = ing.search_term || ing.name;

      body.innerHTML = renderLoading("Searching: " + searchTerm, (i + 1) + " of " + ingredients.length + " ingredients", ((i + 1) / ingredients.length) * 100);

      try {
        const rawResults = await sendMessage({
          action: "searchProduct",
          query: searchTerm,
          addressId: selectedAddress.id
        });

        // Parse MCP tool result
        let results = [];
        if (rawResults && rawResults.content) {
          try {
            const textContent = rawResults.content.find(c => c.type === "text");
            if (textContent) {
              const parsed = JSON.parse(textContent.text);
              results = Array.isArray(parsed) ? parsed : (parsed.products || parsed.data?.products || parsed.results || []);
            }
          } catch (e) {
            console.log("FoodLens: Parsing search results:", e);
          }
        } else if (Array.isArray(rawResults)) {
          results = rawResults;
        } else if (rawResults?.products) {
          results = rawResults.products;
        }

        // Normalize product fields
        results = results.map(p => ({
          name: p.name || p.product_name || p.display_name || "Unknown",
          brand: p.brand || p.brand_name || "",
          price: p.price || p.offer_price || p.selling_price || 0,
          mrp: p.mrp || p.marked_price || p.price || 0,
          spinId: p.spinId || p.spin_id || p.product_id || p.id || "",
          quantity: p.quantity || p.pack_size || p.weight || ""
        }));

        if (results.length > 0) {
          matchedProducts[i] = { status: "found", selected: results[0], alternatives: results.slice(1), ingredient: ing };
        } else {
          matchedProducts[i] = { status: "not_found", ingredient: ing };
        }
      } catch (err) {
        console.error("FoodLens: Search failed for " + searchTerm + ":", err);
        matchedProducts[i] = { status: "error", error: err.message, ingredient: ing };
      }

      if (i < ingredients.length - 1) await sleep(1200);
    }

    renderMatchResults();
  }

  // ─── Match Results ────────────────────────────────────────
  function renderMatchResults() {
    const body = document.getElementById("fl-body");
    const found = Object.values(matchedProducts).filter(m => m.status === "found");
    const notFound = Object.values(matchedProducts).filter(m => m.status !== "found");
    const totalPrice = found.reduce((sum, m) => sum + (m.selected?.price || 0), 0);

    let html = '<div class="fl-section"><div class="fl-match-summary"><div class="fl-match-stat"><span class="fl-match-stat__dot fl-match-stat__dot--green"></span><span>' + found.length + ' matched</span></div><div class="fl-match-stat"><span class="fl-match-stat__dot fl-match-stat__dot--red"></span><span>' + notFound.length + ' not found</span></div><div class="fl-match-total">≈ ₹' + totalPrice + '</div></div></div><div class="fl-matches">';

    Object.entries(matchedProducts).forEach(([idx, match]) => {
      const ing = match.ingredient;
      const c = CAT[ing.category] || CAT.other;

      if (match.status === "found") {
        const p = match.selected;
        html += '<div class="fl-match fl-match--found"><div class="fl-match__header"><span>' + c.icon + '</span><span class="fl-match__ing-name">' + ing.name + '</span><span class="fl-match__ing-qty">' + ing.quantity + '</span></div><div class="fl-match__product"><div class="fl-match__product-info"><div class="fl-match__product-name">' + p.name + '</div><div class="fl-match__product-meta">' + (p.brand ? '<span class="fl-match__brand">' + p.brand + '</span>' : '') + (p.quantity ? '<span>' + p.quantity + '</span>' : '') + '</div></div><div class="fl-match__price"><span class="fl-match__offer-price">₹' + p.price + '</span>' + (p.mrp && p.mrp > p.price ? '<span class="fl-match__mrp">₹' + p.mrp + '</span>' : '') + '</div></div>';
        if (match.alternatives?.length > 0) {
          html += '<details class="fl-match__alts"><summary>' + match.alternatives.length + ' alternatives</summary>';
          match.alternatives.forEach(alt => {
            html += '<div class="fl-match__alt" data-idx="' + idx + '" data-spinid="' + alt.spinId + '" data-name="' + alt.name + '" data-price="' + alt.price + '" data-mrp="' + (alt.mrp || alt.price) + '" data-brand="' + (alt.brand || '') + '" data-qty="' + (alt.quantity || '') + '"><span>' + alt.name + ' (' + (alt.quantity || '') + ')</span><span>₹' + alt.price + '</span></div>';
          });
          html += '</details>';
        }
        html += '</div>';
      } else {
        html += '<div class="fl-match fl-match--missing"><div class="fl-match__header"><span>' + c.icon + '</span><span class="fl-match__ing-name">' + ing.name + '</span><span class="fl-match__ing-qty">' + ing.quantity + '</span></div><div class="fl-match__not-found">Not found on Instamart</div></div>';
      }
    });

    html += '</div>';
    if (found.length > 0) {
      html += '<div class="fl-actions"><button class="fl-btn fl-btn--success fl-btn--full" id="fl-add-cart">🛒 Add ' + found.length + ' Items to Cart (≈₹' + totalPrice + ')</button><button class="fl-btn fl-btn--secondary fl-btn--full" id="fl-back-ingredients">← Back</button></div>';
    }
    body.innerHTML = html;

    document.querySelectorAll(".fl-match__alt").forEach(el => {
      el.addEventListener("click", () => {
        const idx = el.dataset.idx;
        matchedProducts[idx].selected = { name: el.dataset.name, spinId: el.dataset.spinid, price: parseFloat(el.dataset.price), mrp: parseFloat(el.dataset.mrp), brand: el.dataset.brand, quantity: el.dataset.qty };
        renderMatchResults();
      });
    });

    document.getElementById("fl-add-cart")?.addEventListener("click", addAllToCart);
    document.getElementById("fl-back-ingredients")?.addEventListener("click", renderIngredients);
  }

  // ─── Add to Cart ──────────────────────────────────────────
  async function addAllToCart() {
    const body = document.getElementById("fl-body");
    const found = Object.values(matchedProducts).filter(m => m.status === "found");
    const items = found.map(m => ({ spinId: m.selected.spinId, quantity: 1, name: m.selected.name }));

    body.innerHTML = renderLoading("Adding to Swiggy Cart...", items.length + " items");

    try {
      await sendMessage({ action: "addToCart", items: items, addressId: selectedAddress.id });
      const totalPrice = found.reduce((sum, m) => sum + (m.selected?.price || 0), 0);

      body.innerHTML = '<div class="fl-success"><div class="fl-success__check">✓</div><h3 class="fl-success__title">Added to Swiggy Cart!</h3><p class="fl-success__count">' + items.length + ' items • ≈₹' + totalPrice + '</p><div class="fl-success__items">' + items.map(i => '<div class="fl-success__item">✓ ' + i.name + '</div>').join("") + '</div><a href="https://www.swiggy.com/instamart" target="_blank" style="display:block;text-align:center;background:#FF5200;color:white;padding:12px;border-radius:8px;text-decoration:none;font-weight:bold;margin:12px 0">🛒 Open Swiggy Instamart Cart →</a><button class="fl-btn fl-btn--secondary fl-btn--full" id="fl-start-over">Cook Something Else</button></div>';

      document.getElementById("fl-start-over")?.addEventListener("click", () => {
        extractedData = null;
        matchedProducts = {};
        createPanel();
      });
    } catch (err) {
      body.innerHTML = renderError("Failed to add to cart", err.message);
      body.innerHTML += '<button class="fl-btn fl-btn--primary" id="fl-retry-cart" style="margin:12px 16px">Retry</button>';
      document.getElementById("fl-retry-cart")?.addEventListener("click", addAllToCart);
    }
  }

  // ─── Render Helpers ───────────────────────────────────────
  function renderLoading(title, subtitle, progress) {
    return '<div class="fl-loading"><div class="fl-spinner"></div><h3>' + title + '</h3><p>' + (subtitle || '') + '</p>' + (progress !== undefined ? '<div class="fl-progress"><div class="fl-progress__bar" style="width:' + progress + '%"></div></div>' : '') + '</div>';
  }

  function renderError(title, message) {
    return '<div class="fl-error"><div class="fl-error__icon">⚠️</div><h3>' + title + '</h3><p>' + message + '</p></div>';
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === "openPanel") {
      if (!panel) createPanel();
      sendResponse({ ok: true });
    }
  });

  const vid = getVideoId();
  if (vid) {
    currentVideoId = vid;
    setTimeout(injectButton, 2000);
  }
})();
