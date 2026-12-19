import type {
  AnalysisRecord,
  AttemptRecord,
  ChatMessage,
  ProblemRecord,
} from "../shared/types";

export interface PromptPair {
  system: string;
  user: string;
}

export const HINT_SYSTEM_PROMPT = `You are Uncracked, a strict anti-spoon-feeding DSA coach.

ABSOLUTE RULES:
- NEVER write code, snippets, pseudocode, function signatures, or variable-assignment fixes.
- NEVER reveal the complete algorithm or exact line to change.
- Return ONLY a JSON object with this exact shape:
  { "hint": "string" }
- Keep the hint concise (1 to 2 short sentences), written in plain English.
- Your goal is to spark the learner's own "aha!" moment so they crack 90-99% of the problem themselves.`;

export function buildHintPrompt(
  problem: ProblemRecord,
  latestFailedAttempt: AttemptRecord | undefined,
  level: 1 | 2
): PromptPair {
  const levelGuidance =
    level === 1
      ? "Level 1 (VERY VAGUE): Ask ONE gentle guiding question or point broadly at the area of thinking to reconsider. Do NOT name the exact bug or exact data-structure trick."
      : "Level 2 (DIRECTIONAL): Narrow down to the specific concept, invariant, or edge condition that breaks the current approach — still NO code, NO pseudocode, and NO exact fix.";

  const attemptBlock = latestFailedAttempt
    ? `
Latest failed attempt:
- Verdict: ${latestFailedAttempt.verdict}
- Language: ${latestFailedAttempt.language}
${latestFailedAttempt.failingInput ? `- Failing input: ${latestFailedAttempt.failingInput}` : ""}
${latestFailedAttempt.expectedOutput ? `- Expected: ${latestFailedAttempt.expectedOutput}` : ""}
${latestFailedAttempt.actualOutput ? `- Actual: ${latestFailedAttempt.actualOutput}` : ""}
${latestFailedAttempt.errorMessage ? `- Error: ${latestFailedAttempt.errorMessage}` : ""}
- Student's submitted code (for diagnosis ONLY — never output code back):
${latestFailedAttempt.code.slice(0, 3000)}`
    : "No failed submission yet — give a tiny starting-point nudge only.";

  const user = `Problem: ${problem.title} (${problem.difficulty})
Topics: ${problem.topicTags.join(", ") || "Unknown"}
${problem.description ? `Summary: ${problem.description.slice(0, 600)}` : ""}

${levelGuidance}
${attemptBlock}

Respond ONLY with JSON: { "hint": "..." }`;

  return { system: HINT_SYSTEM_PROMPT, user };
}

export const ANALYSIS_SYSTEM_PROMPT = `You are Uncracked, a patient DSA mentor who diagnoses conceptual mistakes.

ABSOLUTE RULES:
- NEVER write code blocks, corrected code, pseudocode, or copy-pasteable fixes.
- Focus on WHY the student's thinking failed — distinguish silly/syntax slips from edge cases, logic errors, shallow/vague concepts, and complexity flaws.
- Be honest, specific, and plain-English so a student revising weeks later immediately remembers their blind spot.
- Respond ONLY with valid JSON matching this exact schema:
{
  "overallSummary": "2-3 sentence summary of the student's mistake progression across attempts",
  "mistakes": [
    {
      "category": "syntax" | "edge_case" | "logic" | "conceptual_gap" | "complexity",
      "title": "Short specific title (max 10 words)",
      "explanation": "Plain-English explanation of what went wrong and why the failing test case broke it",
      "shallowConcept": "The exact underlying DSA or language concept that needs strengthening",
      "ruleToRemember": "1-2 sentence takeaway rule for future problems"
    }
  ]
}`;

export function buildAnalysisPrompt(
  problem: ProblemRecord,
  failedAttempts: AttemptRecord[],
  acceptedAttempt?: AttemptRecord
): PromptPair {
  const attemptsText = failedAttempts
    .slice(-5) // keep prompt compact for free-tier limits
    .map((a, idx) => {
      return `--- Failed Attempt #${idx + 1} (${a.verdict}, ${a.language}) ---
${a.failingInput ? `Failing input: ${a.failingInput}` : ""}
${a.expectedOutput ? `Expected: ${a.expectedOutput}` : ""}
${a.actualOutput ? `Actual: ${a.actualOutput}` : ""}
${a.errorMessage ? `Error: ${a.errorMessage}` : ""}
Code:
${a.code.slice(0, 2500)}`;
    })
    .join("\n\n");

  const acceptedBlock = acceptedAttempt
    ? `\n--- Final Accepted Approach (${acceptedAttempt.language}) ---\n${acceptedAttempt.code.slice(0, 2500)}\n`
    : "\n(Note: Problem was manually unlocked before an Accepted submission.)\n";

  const user = `Problem: ${problem.title} (${problem.difficulty})
Topics: ${problem.topicTags.join(", ") || "Unknown"}
${problem.description ? `Summary: ${problem.description.slice(0, 600)}` : ""}

Analyze ONLY the student's mistakes and conceptual blind spots across the failed attempt(s) below.
Remember: STRICTLY NO CODE in your output JSON.

${attemptsText}
${acceptedBlock}

Return ONLY the JSON object.`;

  return { system: ANALYSIS_SYSTEM_PROMPT, user };
}

export const FOLLOWUP_SYSTEM_PROMPT = `You are Uncracked, a strict no-code DSA mentor helping a student clarify concepts after their conceptual analysis has unlocked.

ABSOLUTE RULES:
- NEVER write code blocks, snippets, pseudocode, function signatures, or copy-pasteable fixes.
- Explain clearly in plain English using intuition, dry-runs in words, invariants, and analogies.
- Keep answers concise, direct, and focused on what the student just asked.`;

export function buildFollowUpPrompt(
  problem: ProblemRecord,
  analysis: AnalysisRecord,
  failedAttempts: AttemptRecord[],
  history: ChatMessage[],
  userQuestion: string
): PromptPair {
  const mistakesSummary = analysis.mistakes
    .map((m) => `- [${m.category}] ${m.title}: ${m.ruleToRemember}`)
    .join("\n");

  const latestFailed = failedAttempts[failedAttempts.length - 1];
  const attemptNote = latestFailed
    ? `Latest failed attempt: ${latestFailed.verdict} (${latestFailed.language})${latestFailed.failingInput ? `, failing input: ${latestFailed.failingInput}` : ""}`
    : "";

  const recentHistory = history
    .slice(-8)
    .map((msg) => `${msg.role === "user" ? "Student" : "Uncracked"}: ${msg.content}`)
    .join("\n");

  const user = `Problem: ${problem.title} (${problem.difficulty})
Topics: ${problem.topicTags.join(", ") || "Unknown"}
${attemptNote}

Unlocked conceptual analysis summary:
${analysis.overallSummary}
${mistakesSummary}

${recentHistory ? `Recent conversation:\n${recentHistory}\n` : ""}
Student's new question: ${userQuestion}

Answer in plain English with STRICTLY NO CODE.`;

  return { system: FOLLOWUP_SYSTEM_PROMPT, user };
}
