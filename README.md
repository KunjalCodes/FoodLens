# 🍳 FoodLens — YouTube Recipe to Swiggy Cart

A Chrome extension that extracts ingredients from YouTube recipe videos and adds them to your Swiggy Instamart cart using AI.

## How It Works

1. Watch a recipe video on YouTube
2. Click the 🍳 FoodLens button
3. AI extracts ingredients from the video transcript
4. Products are matched on Swiggy Instamart
5. One click to add everything to your cart

## Architecture
```
YouTube → Chrome Extension (UI) → Next.js Server (localhost:3000)
                                        ├── Groq AI (ingredient extraction)
                                        └── mcp-remote → Swiggy MCP (product search + cart)
```

## Setup

### 1. Authenticate with Swiggy (one-time)
```bash
npx mcp-remote https://mcp.swiggy.com/im
```
Complete the login in the browser that opens.

### 2. Start the server
```bash
cd server
cp .env.example .env.local    # Add your GROQ_API_KEY
npm install
npm run dev
```

### 3. Load the Chrome extension
1. Open `chrome://extensions`
2. Enable "Developer mode"
3. Click "Load unpacked" → select the `extension/` folder

### 4. Use it
1. Open any YouTube recipe video
2. Click the 🍳 button → Extract → Find on Swiggy → Add to Cart

## API Costs

| Service | Cost |
|---------|------|
| Groq AI | FREE |
| Swiggy MCP | FREE |
| **Total** | **$0/recipe** |

## Tech Stack

- **Chrome Extension** (Manifest V3) — UI layer
- **Next.js 15** — API server
- **Groq** (llama-3.3-70b) — Ingredient extraction
- **mcp-remote** — OAuth + MCP protocol bridge
- **Swiggy MCP** — Product search, cart management
