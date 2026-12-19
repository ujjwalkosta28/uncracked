import { describe, expect, it } from "vitest";
import {
  buildCheatSheetExport,
  buildMarkdownExport,
  buildProblemMarkdownExport,
} from "../src/shared/export";

describe("buildMarkdownExport", () => {
  it("formats problems, failing attempts, hints, analysis, and follow-up chats cleanly", () => {
    const md = buildMarkdownExport({
      problems: [
        {
          slug: "reverse-linked-list",
          title: "Reverse Linked List",
          difficulty: "Easy",
          topicTags: ["Linked List"],
          solved: true,
          lastActivityAt: Date.now(),
        },
      ],
      attempts: [
        {
          id: "a1",
          problemSlug: "reverse-linked-list",
          timestamp: Date.now(),
          language: "cpp",
          code: "dummy",
          verdict: "Wrong Answer",
          failingInput: "[1,2]",
        },
      ],
      hints: [
        {
          id: "h1",
          problemSlug: "reverse-linked-list",
          level: 1,
          text: "Watch what happens to the rest of the list when you redirect a link.",
          createdAt: Date.now(),
        },
      ],
      analyses: [
        {
          problemSlug: "reverse-linked-list",
          unlockedBy: "manual",
          createdAt: Date.now(),
          attemptCountAnalyzed: 1,
          overallSummary: "You lost reference to the remaining nodes.",
          mistakes: [
            {
              category: "conceptual_gap",
              title: "Overwriting next before saving it",
              explanation: "Reassigning next drops the tail.",
              shallowConcept: "Pointer lifetime",
              ruleToRemember: "Save next before reversing a link.",
            },
          ],
        },
      ],
      chats: [
        {
          id: "c1",
          problemSlug: "reverse-linked-list",
          role: "user",
          content: "Why does the tail disappear?",
          createdAt: 1,
        },
        {
          id: "c2",
          problemSlug: "reverse-linked-list",
          role: "assistant",
          content: "Because nothing points to the rest of the chain once you overwrite the link.",
          createdAt: 2,
        },
      ],
    });

    expect(md).toContain("## Reverse Linked List (Easy)");
    expect(md).toContain("### Failing Attempts Summary");
    expect(md).toContain("Hint 1:");
    expect(md).toContain("unlocked via manual");
    expect(md).toContain("[Conceptual Gap] Overwriting next before saving it");
    expect(md).toContain("Tip / Rule to remember:");
    expect(md).toContain("### Follow-up Chat Q&A");
    expect(md).toContain("Why does the tail disappear?");
    expect(md).toContain("Because nothing points to the rest of the chain");
  });
});

describe("buildProblemMarkdownExport", () => {
  it("exports a single problem's complete notes without source code", () => {
    const md = buildProblemMarkdownExport({
      problem: {
        slug: "two-sum",
        title: "Two Sum",
        difficulty: "Easy",
        topicTags: ["Array", "Hash Table"],
        solved: false,
        lastActivityAt: Date.now(),
      },
      attempts: [
        {
          id: "a1",
          problemSlug: "two-sum",
          timestamp: Date.now(),
          language: "cpp",
          code: "SECRET_CODE_SHOULD_NOT_APPEAR",
          verdict: "Wrong Answer",
          failingInput: "[-1,-2,-3,-4,-5]\n-8",
        },
      ],
      hints: [],
      chats: [
        {
          id: "c1",
          problemSlug: "two-sum",
          role: "user",
          content: "How can I improve?",
          createdAt: 1,
        },
      ],
    });

    expect(md).toContain("# Two Sum — Uncracked Notes");
    expect(md).toContain("Failing input:");
    expect(md).not.toContain("SECRET_CODE_SHOULD_NOT_APPEAR");
    expect(md).toContain("How can I improve?");
  });
});

describe("buildCheatSheetExport", () => {
  it("outputs a compact one-line-per-mistake table with mastered status", () => {
    const md = buildCheatSheetExport({
      problems: [
        {
          slug: "two-sum",
          title: "Two Sum",
          difficulty: "Easy",
          topicTags: ["Array"],
          solved: true,
          lastActivityAt: Date.now(),
        },
      ],
      analyses: [
        {
          problemSlug: "two-sum",
          unlockedBy: "accepted",
          createdAt: Date.now(),
          attemptCountAnalyzed: 1,
          overallSummary: "Summary",
          mistakes: [
            {
              category: "logic",
              title: "Lost original index",
              explanation: "Long explanation hidden from cheat sheet.",
              shallowConcept: "Index mapping",
              ruleToRemember: "Pair values with indices before sorting.",
              mastered: true,
            },
            {
              category: "edge_case",
              title: "Missed duplicates",
              explanation: "Long explanation.",
              shallowConcept: "Duplicate handling",
              ruleToRemember: "Store index per occurrence.",
            },
          ],
        },
      ],
    });

    expect(md).toContain("| Got it | Two Sum | Logic | Lost original index | Pair values with indices before sorting. |");
    expect(md).toContain("| Review | Two Sum | Edge Case | Missed duplicates | Store index per occurrence. |");
    expect(md).not.toContain("Long explanation hidden");
  });
});
