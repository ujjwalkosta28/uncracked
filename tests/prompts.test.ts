import { describe, expect, it } from "vitest";
import { buildAnalysisPrompt, buildHintPrompt } from "../src/background/prompts";
import type { AttemptRecord, ProblemRecord } from "../src/shared/types";

const sampleProblem: ProblemRecord = {
  slug: "reverse-linked-list",
  title: "Reverse Linked List",
  difficulty: "Easy",
  topicTags: ["Linked List", "Recursion"],
  solved: false,
  lastActivityAt: Date.now(),
};

const sampleAttempt: AttemptRecord = {
  id: "a1",
  problemSlug: "reverse-linked-list",
  timestamp: Date.now(),
  language: "cpp",
  code: "while (curr) { curr->next = prev; curr = curr->next; }",
  verdict: "Time Limit Exceeded",
  failingInput: "[1,2,3]",
};

describe("buildHintPrompt", () => {
  it("forbids code and marks level 1 as very vague", () => {
    const prompt = buildHintPrompt(sampleProblem, sampleAttempt, 1);
    expect(prompt.system).toMatch(/NEVER write code/i);
    expect(prompt.user).toMatch(/VERY VAGUE/i);
    expect(prompt.user).toContain("[1,2,3]");
  });

  it("marks level 2 as directional without code", () => {
    const prompt = buildHintPrompt(sampleProblem, sampleAttempt, 2);
    expect(prompt.user).toMatch(/DIRECTIONAL/i);
    expect(prompt.user).toMatch(/NO code/i);
  });
});

describe("buildAnalysisPrompt", () => {
  it("includes failing attempts and forbids code output", () => {
    const prompt = buildAnalysisPrompt(sampleProblem, [sampleAttempt]);
    expect(prompt.system).toMatch(/NEVER write code/i);
    expect(prompt.user).toContain("Time Limit Exceeded");
    expect(prompt.user).toContain("Reverse Linked List");
  });
});
