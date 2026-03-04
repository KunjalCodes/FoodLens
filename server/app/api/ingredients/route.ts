import { corsResponse, corsError, corsOptions } from "@/lib/cors";

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const { transcript } = await request.json();
    if (!transcript) return corsError("Missing transcript", 400);

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) return corsError("GROQ_API_KEY not configured", 500);

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 2000,
        messages: [
          {
            role: "system",
            content: `You are a cooking ingredient extractor. Given a recipe transcript/description, extract all ingredients with quantities.

Return JSON: {
  "recipe_name": "string",
  "servings": "string or null",
  "ingredients": [
    {
      "name": "ingredient name (common grocery name)",
      "quantity": "amount with unit",
      "category": "one of: dairy, vegetables, fruits, spices, grains, protein, oils, pantry, condiments, other",
      "search_term": "what to search on Swiggy Instamart (brand-agnostic, e.g. 'onion' not 'large white onion')"
    }
  ]
}

Guidelines:
- Use common Indian grocery names where applicable
- search_term should be simple: "tomato", "milk", "cumin powder" etc.
- Include water/salt only if quantities are notable
- Merge duplicates, sum quantities`,
          },
          {
            role: "user",
            content: `Extract ingredients from:\n\n${transcript.slice(0, 4000)}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("[Groq] Error:", res.status, errText);
      return corsError(`Groq API error: ${res.status}`, 502);
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) return corsError("Empty response from Groq", 502);

    const parsed = JSON.parse(content);
    return corsResponse(parsed);
  } catch (err: any) {
    console.error("[Ingredients] Error:", err);
    return corsError(err.message || "Ingredient extraction failed");
  }
}
