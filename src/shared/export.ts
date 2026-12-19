import type {
  AnalysisRecord,
  AttemptRecord,
  ChatMessage,
  HintEntry,
  MistakeCategory,
  ProblemRecord,
} from "./types";

const CATEGORY_LABELS: Record<MistakeCategory, string> = {
  syntax: "Syntax",
  edge_case: "Edge Case",
  logic: "Logic",
  conceptual_gap: "Conceptual Gap",
  complexity: "Complexity",
};

function formatProblemSection(
  problem: ProblemRecord,
  attempts: AttemptRecord[],
  hints: HintEntry[],
  analysis: AnalysisRecord | undefined,
  chats: ChatMessage[]
): string[] {
  const failedAttempts = attempts.filter(
    (a) => a.verdict.trim().toLowerCase() !== "accepted"
  );

  const lines: string[] = [
    `## ${problem.title} (${problem.difficulty})`,
    `- **Status:** ${problem.solved ? "Solved" : "In Progress"}`,
    `- **Attempts:** ${failedAttempts.length} failed · ${attempts.length} total`,
  ];

  if (problem.topicTags.length > 0) {
    lines.push(`- **Topics:** ${problem.topicTags.join(", ")}`);
  }
  lines.push("");

  // Failing attempt diagnostics (strictly no source code)
  if (failedAttempts.length > 0) {
    lines.push("### Failing Attempts Summary");
    failedAttempts.forEach((a, idx) => {
      const details: string[] = [`**#${idx + 1} ${a.verdict}** (${a.language})`];
      if (a.failingInput) details.push(`Failing input: \`${a.failingInput.replace(/\n/g, " ")}\``);
      if (a.errorMessage) details.push(`Error: ${a.errorMessage.replace(/\n/g, " ").trim()}`);
      lines.push(`- ${details.join(" — ")}`);
    });
    lines.push("");
  }

  // Hints used
  if (hints.length > 0) {
    lines.push("### Vague Hints Used");
    for (const h of hints) {
      lines.push(`- **Hint ${h.level}:** ${h.text}`);
    }
    lines.push("");
  }

  // Full Conceptual Analysis
  if (analysis) {
    lines.push(
      `### Conceptual Analysis _(unlocked via ${analysis.unlockedBy})_`
    );
    lines.push(analysis.overallSummary);
    lines.push("");

    for (const m of analysis.mistakes) {
      lines.push(`#### [${CATEGORY_LABELS[m.category]}] ${m.title}`);
      lines.push(`- **What went wrong:** ${m.explanation}`);
      lines.push(`- **Concept to strengthen:** ${m.shallowConcept}`);
      lines.push(`- **Tip / Rule to remember:** ${m.ruleToRemember}`);
      lines.push("");
    }
  }

  // Follow-up Chat Q&A
  if (chats.length > 0) {
    lines.push("### Follow-up Chat Q&A");
    for (const msg of chats) {
      const speaker = msg.role === "user" ? "**You asked:**" : "**Uncracked explained:**";
      lines.push(`${speaker}`);
      lines.push(msg.content);
      lines.push("");
    }
  }

  return lines;
}

export function buildProblemMarkdownExport(params: {
  problem: ProblemRecord;
  attempts: AttemptRecord[];
  hints: HintEntry[];
  analysis?: AnalysisRecord;
  chats: ChatMessage[];
}): string {
  const header = [
    `# ${params.problem.title} — Uncracked Notes`,
    "",
    `_Exported on ${new Date().toISOString().slice(0, 10)} · Strictly no-code conceptual revision notes_`,
    "",
  ];

  const body = formatProblemSection(
    params.problem,
    params.attempts,
    params.hints,
    params.analysis,
    params.chats
  );

  return [...header, ...body].join("\n");
}

/** Ultra-scannable 60-second cheat sheet: one line per mistake. */
export function buildCheatSheetExport(data: {
  problems: ProblemRecord[];
  analyses: AnalysisRecord[];
}): string {
  const problemBySlug = new Map(data.problems.map((p) => [p.slug, p]));
  const lines: string[] = [
    "# Uncracked — 60-Second Mistake Cheat Sheet",
    "",
    `_Generated ${new Date().toISOString().slice(0, 10)} · Scan before contests or interviews_`,
    "",
    "| Status | Problem | Type | Mistake | Rule to Remember |",
    "| :--- | :--- | :--- | :--- | :--- |",
  ];

  let count = 0;
  for (const a of data.analyses) {
    const title = problemBySlug.get(a.problemSlug)?.title || a.problemSlug;
    for (const m of a.mistakes) {
      count += 1;
      const status = m.mastered ? "Got it" : "Review";
      const safeRule = m.ruleToRemember.replace(/\|/g, "\\|").replace(/\n/g, " ");
      const safeTitle = m.title.replace(/\|/g, "\\|").replace(/\n/g, " ");
      lines.push(
        `| ${status} | ${title} | ${CATEGORY_LABELS[m.category]} | ${safeTitle} | ${safeRule} |`
      );
    }
  }

  if (count === 0) {
    return "# Uncracked — 60-Second Mistake Cheat Sheet\n\nNo analyzed mistakes yet.";
  }

  return lines.join("\n");
}

export function buildMarkdownExport(data: {
  problems: ProblemRecord[];
  attempts: AttemptRecord[];
  hints: HintEntry[];
  analyses: AnalysisRecord[];
  chats?: ChatMessage[];
}): string {
  const analysisBySlug = new Map(data.analyses.map((a) => [a.problemSlug, a]));
  const allChats = data.chats || [];

  const lines: string[] = [
    "# Uncracked — DSA Mistake & Concept Journal",
    "",
    `_Exported on ${new Date().toISOString().slice(0, 10)} · Strictly no-code revision notes_`,
    "",
  ];

  if (data.problems.length === 0) {
    lines.push("No problems captured yet.");
    return lines.join("\n");
  }

  for (const problem of data.problems) {
    const pAttempts = data.attempts.filter((a) => a.problemSlug === problem.slug);
    const pHints = data.hints.filter((h) => h.problemSlug === problem.slug);
    const analysis = analysisBySlug.get(problem.slug);
    const pChats = allChats.filter((c) => c.problemSlug === problem.slug);

    lines.push(
      ...formatProblemSection(problem, pAttempts, pHints, analysis, pChats)
    );
    lines.push("---");
    lines.push("");
  }

  return lines.join("\n");
}
