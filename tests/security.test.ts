import { describe, expect, it } from "vitest";
import {
  isTrustedLeetCodeSender,
  sanitizeProblemMetaPayload,
  sanitizeSubmissionPayload,
  validateEndpointUrl,
} from "../src/shared/security";

describe("validateEndpointUrl", () => {
  it("allows https remote URLs and http localhost", () => {
    expect(validateEndpointUrl("https://api.groq.com/openai/v1/").valid).toBe(true);
    expect(validateEndpointUrl("http://localhost:11434/v1").valid).toBe(true);
    expect(validateEndpointUrl("http://127.0.0.1:11434/v1").valid).toBe(true);
  });

  it("rejects non-HTTPS remote URLs", () => {
    const res = validateEndpointUrl("http://api.example.com/v1");
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/https/i);
  });
});

describe("isTrustedLeetCodeSender", () => {
  it("accepts only https://leetcode.com/problems/* URLs", () => {
    expect(isTrustedLeetCodeSender("https://leetcode.com/problems/two-sum/")).toBe(true);
    expect(isTrustedLeetCodeSender("https://evil.com/problems/two-sum/")).toBe(false);
    expect(isTrustedLeetCodeSender("http://leetcode.com/problems/two-sum/")).toBe(false);
    expect(isTrustedLeetCodeSender(undefined)).toBe(false);
  });
});

describe("sanitizeSubmissionPayload", () => {
  it("rejects invalid slugs or missing verdicts", () => {
    expect(sanitizeSubmissionPayload({ problemSlug: "../bad", verdict: "Accepted" })).toBeNull();
    expect(sanitizeSubmissionPayload({ problemSlug: "two-sum", verdict: "" })).toBeNull();
  });

  it("clamps oversized fields and keeps valid data", () => {
    const res = sanitizeSubmissionPayload({
      problemSlug: "two-sum",
      language: "cpp",
      verdict: "Wrong Answer",
      code: "x".repeat(60_000),
      failingInput: "[1,2]",
    });
    expect(res).not.toBeNull();
    expect(res!.code.length).toBe(50_000);
    expect(res!.failingInput).toBe("[1,2]");
  });
});

describe("sanitizeProblemMetaPayload", () => {
  it("validates difficulty and clamps topic tags", () => {
    const res = sanitizeProblemMetaPayload({
      slug: "two-sum",
      title: "Two Sum",
      difficulty: "Easy",
      topicTags: ["Array", "", "Hash Table"],
    });
    expect(res?.difficulty).toBe("Easy");
    expect(res?.topicTags).toEqual(["Array", "Hash Table"]);
  });
});
