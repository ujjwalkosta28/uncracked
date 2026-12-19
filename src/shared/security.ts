import type {
  Difficulty,
  ProblemRecord,
  SubmissionCapturedPayload,
} from "./types";

const VALID_SLUGS = /^[a-z0-9-]{1,120}$/i;
const VALID_DIFFICULTIES = new Set<Difficulty>([
  "Easy",
  "Medium",
  "Hard",
  "Unknown",
]);

export function isLocalhostUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return (
      u.protocol === "http:" &&
      (u.hostname === "localhost" || u.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

/**
 * Enforces HTTPS for all remote endpoints; only localhost / 127.0.0.1 may use HTTP.
 */
export function validateEndpointUrl(rawUrl: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "https:") {
      return { valid: true, normalized: parsed.toString().replace(/\/+$/, "") };
    }
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return { valid: true, normalized: parsed.toString().replace(/\/+$/, "") };
    }
    return {
      valid: false,
      error: "Remote AI endpoints must use https:// (http:// is only allowed for localhost).",
    };
  } catch {
    return { valid: false, error: "Invalid Base URL." };
  }
}

export function isTrustedLeetCodeSender(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "leetcode.com" &&
      parsed.pathname.startsWith("/problems/")
    );
  } catch {
    return false;
  }
}

function clampString(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

export function sanitizeProblemMetaPayload(
  raw: unknown
): (Partial<ProblemRecord> & { slug: string }) | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.slug !== "string" || !VALID_SLUGS.test(obj.slug)) {
    return null;
  }

  const difficulty = VALID_DIFFICULTIES.has(obj.difficulty as Difficulty)
    ? (obj.difficulty as Difficulty)
    : undefined;

  const topicTags = Array.isArray(obj.topicTags)
    ? obj.topicTags
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .slice(0, 20)
        .map((t) => t.trim().slice(0, 60))
    : undefined;

  return {
    slug: obj.slug,
    title: clampString(obj.title, 200),
    difficulty,
    topicTags,
    description: clampString(obj.description, 2000),
  };
}

export function sanitizeSubmissionPayload(
  raw: unknown
): SubmissionCapturedPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.problemSlug !== "string" || !VALID_SLUGS.test(obj.problemSlug)) {
    return null;
  }
  const verdict = clampString(obj.verdict, 64);
  if (!verdict) return null;

  const language = clampString(obj.language, 40) || "unknown";
  const code = typeof obj.code === "string" ? obj.code.slice(0, 50_000) : "";

  return {
    problemSlug: obj.problemSlug,
    title: clampString(obj.title, 200),
    difficulty: VALID_DIFFICULTIES.has(obj.difficulty as Difficulty)
      ? (obj.difficulty as Difficulty)
      : undefined,
    topicTags: Array.isArray(obj.topicTags)
      ? obj.topicTags
          .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          .slice(0, 20)
          .map((t) => t.trim().slice(0, 60))
      : undefined,
    description: clampString(obj.description, 2000),
    language,
    code,
    verdict,
    failingInput: clampString(obj.failingInput, 4000),
    expectedOutput: clampString(obj.expectedOutput, 2000),
    actualOutput: clampString(obj.actualOutput, 2000),
    errorMessage: clampString(obj.errorMessage, 4000),
    totalCorrect:
      typeof obj.totalCorrect === "number" && obj.totalCorrect >= 0
        ? obj.totalCorrect
        : undefined,
    totalTestcases:
      typeof obj.totalTestcases === "number" && obj.totalTestcases >= 0
        ? obj.totalTestcases
        : undefined,
    timestamp:
      typeof obj.timestamp === "number" && obj.timestamp > 0
        ? obj.timestamp
        : Date.now(),
  };
}
