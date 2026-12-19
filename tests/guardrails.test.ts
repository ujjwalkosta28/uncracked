import { describe, expect, it } from "vitest";
import {
  extractJsonObject,
  sanitizeAnalysisResponse,
  sanitizeChatResponse,
  sanitizeHintResponse,
  stripCodeBlocks,
} from "../src/background/guardrails";

describe("stripCodeBlocks", () => {
  it("removes fenced code blocks completely", () => {
    const raw = "Look at your pointer order.\n```cpp\ncurr->next = prev;\n```\nTry again.";
    const cleaned = stripCodeBlocks(raw);
    expect(cleaned).not.toContain("curr->next");
    expect(cleaned).toContain("code omitted");
  });
});

describe("extractJsonObject", () => {
  it("extracts JSON wrapped in markdown fences", () => {
    const raw = "Here you go:\n```json\n{\"hint\":\"Trace an empty list.\"}\n```";
    expect(extractJsonObject(raw)).toBe('{"hint":"Trace an empty list."}');
  });
});

describe("sanitizeHintResponse", () => {
  it("parses valid hint JSON and strips leaked code", () => {
    const raw = JSON.stringify({
      hint: "What happens if head is null? ```js\nif (!head) return;\n```",
    });
    const hint = sanitizeHintResponse(raw);
    expect(hint).toContain("What happens if head is null?");
    expect(hint).not.toContain("if (!head)");
  });

  it("degrades gracefully for plain text output", () => {
    const hint = sanitizeHintResponse("Think about what state gets overwritten first.");
    expect(hint).toBe("Think about what state gets overwritten first.");
  });
});

describe("sanitizeAnalysisResponse", () => {
  it("normalizes categories and strips code blocks from fields", () => {
    const raw = JSON.stringify({
      overallSummary: "You lost track of references during reversal.",
      mistakes: [
        {
          category: "conceptual_gap",
          title: "Pointer overwrite before saving",
          explanation: "You redirected next early. ```py\nprev = curr\n```",
          shallowConcept: "Linked list pointer lifetime",
          ruleToRemember: "Always save the next reference before mutating links.",
        },
        {
          category: "unknown_cat",
          title: "Invalid category fallback",
          explanation: "Off-by-one loop bound.",
          shallowConcept: "Loop invariants",
          ruleToRemember: "Check the last valid index explicitly.",
        },
      ],
    });

    const parsed = sanitizeAnalysisResponse(raw);
    expect(parsed.mistakes).toHaveLength(2);
    expect(parsed.mistakes[0].category).toBe("conceptual_gap");
    expect(parsed.mistakes[0].explanation).not.toContain("prev = curr");
    expect(parsed.mistakes[1].category).toBe("logic");
  });
});

describe("sanitizeChatResponse", () => {
  it("strips code blocks from follow-up chat replies", () => {
    const raw = "Think of storing seen numbers.\n```cpp\nunordered_map<int,int> mp;\n```\nThat avoids sorting.";
    const cleaned = sanitizeChatResponse(raw);
    expect(cleaned).not.toContain("unordered_map");
    expect(cleaned).toContain("That avoids sorting.");
  });
});
