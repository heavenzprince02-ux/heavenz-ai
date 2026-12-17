const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

async function askOpenAI(message, env) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "authorization": `Bearer ${env.OPENAI_API_KEY}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model: env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are HEAVENZ AI, a helpful, honest and safety-conscious assistant. Give clear, practical answers. Do not claim to have performed actions you have not performed." },
        { role: "user", content: message }
      ]
    }),
    signal: AbortSignal.timeout(30000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `OpenAI request failed (${response.status})`);
  return data.choices?.[0]?.message?.content || "The AI returned an empty response.";
}

async function askGemini(message, env) {
  const model = env.GEMINI_MODEL || "gemini-2.5-flash";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: "You are HEAVENZ AI, a helpful, honest and safety-conscious assistant. Give clear, practical answers. Do not claim to have performed actions you have not performed." }]
      },
      contents: [{ role: "user", parts: [{ text: message }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
    }),
    signal: AbortSignal.timeout(30000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `Gemini request failed (${response.status})`);
  return data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim() || "The AI returned an empty response.";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({
        service: "HEAVENZ AI",
        status: "online",
        version: "0.1.0",
        aiConfigured: Boolean(env.OPENAI_API_KEY || env.GEMINI_API_KEY),
        providers: {
          openai: Boolean(env.OPENAI_API_KEY),
          gemini: Boolean(env.GEMINI_API_KEY)
        }
      });
    }

    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return json({ error: "Use POST for chat requests." }, 405);
      }

      const declaredLength = Number(request.headers.get("content-length") || 0);
      if (declaredLength > 12000) return json({ error: "Message is too large." }, 413);

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Please send a valid JSON message." }, 400);
      }

      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message) return json({ error: "Please enter a message." }, 400);
      if (message.length > 6000) return json({ error: "Please keep messages under 6,000 characters." }, 413);

      const hasOpenAI = Boolean(env.OPENAI_API_KEY);
      const hasGemini = Boolean(env.GEMINI_API_KEY);
      if (!hasOpenAI && !hasGemini) {
        return json({
          error: "HEAVENZ AI is online, but no AI provider key has been added yet. Add an OPENAI_API_KEY or GEMINI_API_KEY secret in Cloudflare to activate chat."
        }, 503);
      }

      const preferred = (env.AI_PROVIDER || "openai").toLowerCase();
      const providers = preferred === "gemini"
        ? [["Gemini", hasGemini, askGemini], ["OpenAI", hasOpenAI, askOpenAI]]
        : [["OpenAI", hasOpenAI, askOpenAI], ["Gemini", hasGemini, askGemini]];

      let lastError;
      for (const [name, available, call] of providers) {
        if (!available) continue;
        try {
          const reply = await call(message, env);
          return json({ reply, provider: name });
        } catch (error) {
          lastError = error;
        }
      }
      return json({ error: lastError?.message || "The AI providers are temporarily unavailable." }, 502);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "API endpoint not found." }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};
