import { isLocalhostUrl, validateEndpointUrl } from "../shared/security";
import type { AISettings } from "../shared/types";
import type { PromptPair } from "./prompts";

const REQUEST_TIMEOUT_MS = 12_000;
const RETRY_DELAY_MS = 1_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  endpoint: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(endpoint, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error(
        `AI request timed out after ${Math.round(timeoutMs / 1000)}s. The provider may be overloaded — try again or switch model.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Minimal OpenAI-compatible chat completion client with timeout + 1 retry on 429/503.
 * Works with Google Gemini (OpenAI endpoint), Groq, OpenAI, and local Ollama.
 */
export async function callLLM(settings: AISettings, prompt: PromptPair): Promise<string> {
  const endpointCheck = validateEndpointUrl(settings.baseUrl);
  if (!endpointCheck.valid || !endpointCheck.normalized) {
    throw new Error(endpointCheck.error || "Invalid AI Base URL.");
  }

  const isLocal =
    settings.provider === "ollama" || isLocalhostUrl(endpointCheck.normalized);

  if (!isLocal && !settings.apiKey.trim()) {
    throw new Error("Add your API key in Uncracked Settings (or switch to local Ollama).");
  }

  const endpoint = `${endpointCheck.normalized}/chat/completions`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  // Never attach cloud API keys to local Ollama requests
  if (settings.provider !== "ollama" && settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }

  const body = JSON.stringify({
    model: settings.model,
    temperature: 0.3,
    messages: [
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user },
    ],
  });

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetchWithTimeout(
      endpoint,
      { method: "POST", headers, body },
      REQUEST_TIMEOUT_MS
    );

    if (res.ok) {
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data?.choices?.[0]?.message?.content;
      if (!content || typeof content !== "string") {
        throw new Error("AI returned an empty response.");
      }
      return content;
    }

    const errText = await res.text().catch(() => "");
    lastError = new Error(
      `AI request failed (${res.status}): ${errText.slice(0, 200) || res.statusText}`
    );

    // Retry once on transient high-demand / rate-limit errors
    if ((res.status === 503 || res.status === 429) && attempt === 0) {
      await sleep(RETRY_DELAY_MS);
      continue;
    }

    throw lastError;
  }

  throw lastError || new Error("AI request failed.");
}
