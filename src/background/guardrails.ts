import type { MistakeCategory, MistakeItem } from "../shared/types";

const VALID_CATEGORIES = new Set<MistakeCategory>([
  "syntax",
  "edge_case",
  "logic",
  "conceptual_gap",
  "complexity",
]);

/**
 * Removes any fenced code blocks (```...```) so a solution never accidentally leaks
 * into hints or conceptual notes even if an LLM ignores the system prompt.
 */
export function stripCodeBlocks(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, "[code omitted — Uncracked is strictly no-code]")
    .replace(/\s{3,}/g, "\n\n")
    .trim();
}

/**
 * Extracts a JSON object string from raw LLM output (handles ```json ... ``` wrappers
 * or brief leading/trailing commentary).
 */
export function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();

  // Only unwrap outer ```json ... ``` fence so inner backticks inside JSON strings don't break parsing.
  const outerFence = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (outerFence && outerFence[1]) {
    return outerFence[1].trim();
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return trimmed;
}

export function sanitizeHintResponse(raw: string): string {
  try {
    const parsed = JSON.parse(extractJsonObject(raw)) as { hint?: unknown };
    if (typeof parsed.hint === "string" && parsed.hint.trim().length > 0) {
      return stripCodeBlocks(parsed.hint);
    }
  } catch {
    // Fall back to sanitized plain text if model didn't wrap in JSON
  }

  const cleaned = stripCodeBlocks(raw);
  return cleaned || "Pause and trace the smallest failing input by hand before checking your loop or pointer order.";
}

export interface ParsedAnalysis {
  overallSummary: string;
  mistakes: MistakeItem[];
}

export function sanitizeAnalysisResponse(raw: string): ParsedAnalysis {
  const jsonText = extractJsonObject(raw);
  let parsed: { overallSummary?: unknown; mistakes?: unknown };

  try {
    parsed = JSON.parse(jsonText) as { overallSummary?: unknown; mistakes?: unknown };
  } catch {
    return {
      overallSummary: stripCodeBlocks(raw).slice(0, 600) || "Could not parse structured analysis.",
      mistakes: [],
    };
  }

  const overallSummary =
    typeof parsed.overallSummary === "string" && parsed.overallSummary.trim().length > 0
      ? stripCodeBlocks(parsed.overallSummary)
      : "Review the conceptual gaps identified below from your failed attempts.";

  const rawMistakes = Array.isArray(parsed.mistakes) ? parsed.mistakes : [];
  const mistakes: MistakeItem[] = rawMistakes
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => {
      const cat = String(item.category || "logic") as MistakeCategory;
      return {
        category: VALID_CATEGORIES.has(cat) ? cat : "logic",
        title: stripCodeBlocks(String(item.title || "Mistake observed")).slice(0, 120),
        explanation: stripCodeBlocks(String(item.explanation || "")),
        shallowConcept: stripCodeBlocks(String(item.shallowConcept || "Core problem invariant")),
        ruleToRemember: stripCodeBlocks(String(item.ruleToRemember || "")),
      };
    })
    .filter((m) => m.explanation.length > 0 || m.ruleToRemember.length > 0);

  return { overallSummary, mistakes };
}

export function sanitizeChatResponse(raw: string): string {
  const cleaned = stripCodeBlocks(raw);
  return cleaned || "I could not generate a no-code explanation for that — try rephrasing your question.";
}
