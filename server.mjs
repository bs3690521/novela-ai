import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const providers = {
  groq: {
    name: "Groq",
    freeTier: true,
    models: {
      "openai/gpt-oss-20b": "GPT-OSS 20B · Rápida",
      "openai/gpt-oss-120b": "GPT-OSS 120B · Avanzada"
    }
  },
  gemini: {
    name: "Google Gemini",
    freeTier: true,
    models: {
      "gemini-3.5-flash-lite": "3.5 Flash-Lite · Rápida"
    }
  },
  anthropic: {
    name: "Anthropic Claude",
    freeTier: false,
    models: {
      "claude-haiku-4-5-20251001": "Haiku 4.5 · Rápida",
      "claude-sonnet-4-5-20250929": "Sonnet 4.5 · Equilibrada",
      "claude-opus-4-5-20251101": "Opus 4.5 · Avanzada"
    }
  }
};
const apiKeys = {
  groq: process.env.GROQ_API_KEY || "",
  gemini: process.env.GEMINI_API_KEY || "",
  anthropic: process.env.ANTHROPIC_API_KEY || ""
};
const publicMode = process.env.NOVELA_PUBLIC_MODE === "true";
const requestedProvider = process.env.NOVELA_PROVIDER;
const configuredProvider = ["gemini", "groq", "anthropic"].find(provider => apiKeys[provider]);
let activeProvider = Object.hasOwn(providers, requestedProvider) && (apiKeys[requestedProvider] || !publicMode)
  ? requestedProvider
  : publicMode && configuredProvider
    ? configuredProvider
    : Object.hasOwn(providers, requestedProvider)
      ? requestedProvider
      : configuredProvider || "gemini";
const modelEnvironment = {
  groq: "GROQ_MODEL",
  gemini: "GEMINI_MODEL",
  anthropic: "ANTHROPIC_MODEL"
};
const initialModel = process.env[modelEnvironment[activeProvider]];
let activeModel = initialModel && Object.hasOwn(providers[activeProvider].models, initialModel)
  ? initialModel
  : Object.keys(providers[activeProvider].models)[0];
const maxBodyBytes = 1024 * 1024;
const chatRequestsPerMinute = Number(process.env.CHAT_REQUESTS_PER_MINUTE || 60);
let chatWindowStartedAt = Date.now();
let chatRequestsInWindow = 0;
const systemPrompt = [
  "Sos Novela, una asistente de IA útil, cálida y clara.",
  "Respondé en español y adaptá el tono al usuario.",
  "Sé directa y precisa; explicá los pasos cuando ayude.",
  "Si falta información importante, hacé una pregunta breve en vez de inventar.",
  "No afirmes haber realizado acciones que no podés ejecutar."
].join(" ");

function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > maxBodyBytes) {
      const error = new Error("El mensaje es demasiado largo.");
      error.status = 413;
      throw error;
    }
  }
  try {
    return JSON.parse(body);
  } catch {
    const error = new Error("El pedido no tiene un formato válido.");
    error.status = 400;
    throw error;
  }
}

async function servePage(response) {
  const path = join(here, "index.html");
  await stat(path);
  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff"
  });
  createReadStream(path).pipe(response);
}

async function handleChat(request, response) {
  const providerKey = activeProvider;
  const provider = providers[providerKey];
  const model = activeModel;
  const apiKey = apiKeys[providerKey];
  if (!apiKey) {
    const providerName = provider.name;
    sendJson(response, 503, { error: `Configurá una API key de ${providerName} desde el botón API.` });
    return;
  }

  const payload = await readJson(request);
  if (!Array.isArray(payload.messages) || payload.messages.length === 0 || payload.messages.length > 40) {
    sendJson(response, 400, { error: "El historial del chat no es válido." });
    return;
  }
  const messages = payload.messages.map(message => {
    if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
      throw Object.assign(new Error("El historial del chat contiene un mensaje no válido."), { status: 400 });
    }
    return { role: message.role, content: message.content.slice(0, 12000) };
  });
  if (messages[messages.length - 1].role !== "user") {
    sendJson(response, 400, { error: "El último mensaje debe ser del usuario." });
    return;
  }

  const now = Date.now();
  if (now - chatWindowStartedAt >= 60_000) {
    chatWindowStartedAt = now;
    chatRequestsInWindow = 0;
  }
  if (chatRequestsInWindow >= chatRequestsPerMinute) {
    sendJson(response, 429, { error: "Novela alcanzó el límite temporal de mensajes. Esperá un minuto e intentá de nuevo." });
    return;
  }
  chatRequestsInWindow += 1;

  const upstream = providerKey === "groq"
    ? await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            ...messages
          ],
          max_completion_tokens: 1200
        }),
        signal: AbortSignal.timeout(60000)
      })
    : providerKey === "gemini"
      ? await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          model,
          input: messages.map(message => ({
            type: message.role === "assistant" ? "model_output" : "user_input",
            content: [{ type: "text", text: message.content }]
          })),
          system_instruction: systemPrompt,
          generation_config: { max_output_tokens: 1200 },
          store: false
        }),
        signal: AbortSignal.timeout(60000)
      })
      : await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01"
          },
          body: JSON.stringify({
            model,
            max_tokens: 1200,
            system: systemPrompt,
            messages
          }),
          signal: AbortSignal.timeout(60000)
        });
  const result = await upstream.json().catch(() => null);
  if (!upstream.ok) {
    const message = result?.error?.message || `${provider.name} respondió con el estado ${upstream.status}.`;
    sendJson(response, upstream.status, { error: message });
    return;
  }
  const reply = providerKey === "groq"
    ? result?.choices?.[0]?.message?.content?.trim()
    : providerKey === "gemini"
      ? result?.steps
      ?.filter(step => step.type === "model_output")
      .flatMap(step => Array.isArray(step.content) ? step.content : [])
      .filter(item => item.type === "text" && typeof item.text === "string")
      .map(item => item.text)
      .join("\n")
      .trim()
      : Array.isArray(result?.content)
        ? result.content.filter(item => item.type === "text").map(item => item.text).join("\n").trim()
        : "";
  if (!reply) {
    sendJson(response, 502, { error: `${provider.name} no devolvió texto. Intentá de nuevo.` });
    return;
  }
  sendJson(response, 200, { reply });
}

async function handleSettings(request, response) {
  if (request.headers["sec-fetch-site"] !== "same-origin" || !request.headers.origin) {
    sendJson(response, 403, { error: "La configuración debe enviarse desde la página de Novela." });
    return;
  }
  const payload = await readJson(request);
  if (typeof payload.provider !== "string" || !Object.hasOwn(providers, payload.provider)) {
    sendJson(response, 400, { error: "Elegí un proveedor de IA válido." });
    return;
  }
  if (typeof payload.model !== "string" || !Object.hasOwn(providers[payload.provider].models, payload.model)) {
    sendJson(response, 400, { error: "Elegí una versión de IA válida para ese proveedor." });
    return;
  }
  if (publicMode && (payload.provider !== activeProvider || payload.apiKey !== undefined || payload.clearApiKey === true)) {
    sendJson(response, 403, { error: "En esta publicación la API key se administra de forma privada en el servidor." });
    return;
  }
  if (payload.clearApiKey === true) {
    apiKeys[payload.provider] = "";
  } else if (payload.apiKey !== undefined) {
    if (typeof payload.apiKey !== "string" || payload.apiKey.length > 512) {
      sendJson(response, 400, { error: "La API key no tiene un formato válido." });
      return;
    }
    if (payload.apiKey.trim()) apiKeys[payload.provider] = payload.apiKey.trim();
  }
  activeProvider = payload.provider;
  activeModel = payload.model;
  sendJson(response, 200, {
    configured: Boolean(apiKeys[activeProvider]),
    provider: activeProvider,
    providerName: providers[activeProvider].name,
    freeTier: providers[activeProvider].freeTier,
    model: activeModel,
    modelName: providers[activeProvider].models[activeModel]
  });
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      await servePage(response);
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/status") {
      sendJson(response, 200, {
        configured: Boolean(apiKeys[activeProvider]),
        provider: activeProvider,
        providerName: providers[activeProvider].name,
        freeTier: providers[activeProvider].freeTier,
        publicMode,
        model: activeModel,
        modelName: providers[activeProvider].models[activeModel],
        providers: Object.fromEntries(Object.entries(providers)
          .filter(([key]) => !publicMode || key === activeProvider)
          .map(([key, provider]) => [
          key,
          {
            name: provider.name,
            freeTier: provider.freeTier,
            models: Object.entries(provider.models).map(([id, label]) => ({ id, label }))
          }
        ]))
      });
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/settings") {
      await handleSettings(request, response);
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/chat") {
      await handleChat(request, response);
      return;
    }
    sendJson(response, 404, { error: "No se encontró esa ruta." });
  } catch (error) {
    if (response.headersSent) {
      response.destroy();
      return;
    }
    const status = error.status || (error.name === "TimeoutError" ? 504 : 500);
    if (status >= 500) console.error("Error procesando el pedido de Novela:", error.message);
    sendJson(response, status, {
      error: status === 504 ? "La respuesta tardó demasiado. Intentá de nuevo." : error.message || "Ocurrió un error en el servidor."
    });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Novela escuchando en http://localhost:${port}`);
});
