import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Lightbulb,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  Sparkles,
  Unlock,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import type {
  AnalysisRecord,
  AttemptRecord,
  ChatMessage,
  HintEntry,
  MistakeCategory,
  ProblemRecord,
} from "../../shared/types";

interface QuestionViewProps {
  problem: ProblemRecord;
  attempts: AttemptRecord[];
  hints: HintEntry[];
  analysis?: AnalysisRecord;
  chats: ChatMessage[];
  onBack: () => void;
  onRequestHint: (slug: string, level: 1 | 2) => Promise<void>;
  onRunAnalysis: (slug: string, unlockedBy: "accepted" | "manual") => Promise<void>;
  onSendChat: (slug: string, message: string) => Promise<void>;
  onToggleMastered: (slug: string, index: number) => Promise<void>;
  onDownloadNotes: () => void;
}

/** Tiny safe inline renderer for **bold** and `inline code` in AI follow-up replies. */
function renderFormattedText(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-neutral-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded bg-lc-elevated px-1 py-0.5 text-[11px] text-lc-amber"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

const CATEGORY_META: Record<
  MistakeCategory,
  { label: string; badgeClass: string }
> = {
  syntax: {
    label: "Syntax",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  edge_case: {
    label: "Edge Case",
    badgeClass: "bg-lc-yellow/15 text-lc-yellow border-lc-yellow/30",
  },
  logic: {
    label: "Logic",
    badgeClass: "bg-lc-amber/15 text-lc-amber border-lc-amber/30",
  },
  conceptual_gap: {
    label: "Conceptual Gap",
    badgeClass: "bg-lc-red/15 text-lc-red border-lc-red/30",
  },
  complexity: {
    label: "Complexity",
    badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  },
};

const DIFFICULTY_STYLE: Record<ProblemRecord["difficulty"], string> = {
  Easy: "text-lc-green bg-lc-green/10",
  Medium: "text-lc-yellow bg-lc-yellow/10",
  Hard: "text-lc-red bg-lc-red/10",
  Unknown: "text-neutral-400 bg-neutral-500/10",
};

export function QuestionView({
  problem,
  attempts,
  hints,
  analysis,
  chats,
  onBack,
  onRequestHint,
  onRunAnalysis,
  onSendChat,
  onToggleMastered,
  onDownloadNotes,
}: QuestionViewProps) {
  const [hintLoading, setHintLoading] = useState<1 | 2 | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [confirmManualUnlock, setConfirmManualUnlock] = useState(false);
  const [showAttempts, setShowAttempts] = useState(false);
  const [expandedMistakes, setExpandedMistakes] = useState<Record<number, boolean>>({});
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleExpanded(index: number) {
    setExpandedMistakes((prev) => ({ ...prev, [index]: !prev[index] }));
  }

  const failedAttempts = attempts.filter(
    (a) => a.verdict.trim().toLowerCase() !== "accepted"
  );
  const hint1 = hints.find((h) => h.level === 1);
  const hint2 = hints.find((h) => h.level === 2);

  async function handleHint(level: 1 | 2) {
    setError(null);
    setHintLoading(level);
    try {
      await onRequestHint(problem.slug, level);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate hint.");
    } finally {
      setHintLoading(null);
    }
  }

  async function handleAnalysis(unlockedBy: "accepted" | "manual") {
    setError(null);
    setConfirmManualUnlock(false);
    setAnalysisLoading(true);
    try {
      await onRunAnalysis(problem.slug, unlockedBy);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run analysis.");
    } finally {
      setAnalysisLoading(false);
    }
  }

  async function handleChatSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatLoading) return;
    setError(null);
    setChatInput("");
    setChatLoading(true);
    try {
      await onSendChat(problem.slug, text);
    } catch (err) {
      setChatInput(text);
      setError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setChatLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 p-3 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <button
          onClick={onBack}
          className="flex w-fit items-center gap-1 text-xs text-neutral-400 transition hover:text-neutral-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All questions
        </button>

        <div className="flex items-start justify-between gap-2">
          <h2 className="text-sm font-semibold leading-snug text-neutral-100">
            {problem.title}
          </h2>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${DIFFICULTY_STYLE[problem.difficulty]}`}
          >
            {problem.difficulty}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-400">
          {problem.solved ? (
            <span className="flex items-center gap-1 text-lc-green">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Solved
            </span>
          ) : (
            <span className="text-lc-yellow">In progress</span>
          )}
          <span>·</span>
          <span>{failedAttempts.length} failed</span>
          <span>·</span>
          <span>{attempts.length} total</span>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-lc-red/30 bg-lc-red/10 p-2.5 text-xs text-rose-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lc-red" />
          <span>{error}</span>
        </div>
      )}

      {/* Stuck Mode: Vague No-Code Hints */}
      <section className="flex flex-col gap-2.5 rounded-lg border border-lc-border bg-lc-card p-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-200">
          <Lightbulb className="h-3.5 w-3.5 text-lc-yellow" />
          Stuck Mode (Strictly No Code)
        </div>

        {hint1 && (
          <div className="rounded-md border border-lc-border bg-lc-bg p-2.5 text-xs leading-relaxed text-neutral-300">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-lc-yellow">
              Hint 1 · Vague Nudge
            </span>
            {hint1.text}
          </div>
        )}

        {hint2 && (
          <div className="rounded-md border border-lc-border bg-lc-bg p-2.5 text-xs leading-relaxed text-neutral-300">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-lc-amber">
              Hint 2 · Direction
            </span>
            {hint2.text}
          </div>
        )}

        <div className="flex gap-2">
          {!hint1 && (
            <button
              onClick={() => handleHint(1)}
              disabled={hintLoading !== null}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-lc-elevated px-3 py-1.5 text-xs font-medium text-neutral-100 ring-1 ring-lc-border transition hover:bg-neutral-700 disabled:opacity-60"
            >
              {hintLoading === 1 && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Get Vague Hint (1)
            </button>
          )}
          {hint1 && !hint2 && (
            <button
              onClick={() => handleHint(2)}
              disabled={hintLoading !== null}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-lc-elevated px-3 py-1.5 text-xs font-medium text-neutral-100 ring-1 ring-lc-border transition hover:bg-neutral-700 disabled:opacity-60"
            >
              {hintLoading === 2 && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Need Hint 2 (Direction)
            </button>
          )}
          {hint1 && hint2 && (
            <p className="text-[11px] text-neutral-500">
              Both hints used — trace the smallest failing case by hand.
            </p>
          )}
        </div>
      </section>

      {/* Conceptual Analysis Section */}
      <section className="flex flex-col gap-3 rounded-lg border border-lc-border bg-lc-card p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-200">
            {analysis ? (
              <Sparkles className="h-3.5 w-3.5 text-lc-amber" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-neutral-500" />
            )}
            Full Conceptual Analysis
          </div>
          {analysis && (
            <span className="rounded bg-lc-bg px-1.5 py-0.5 text-[10px] text-neutral-400">
              {analysis.unlockedBy === "accepted" ? "Auto-unlocked" : "Manual unlock"}
            </span>
          )}
        </div>

        {analysis ? (
          <div className="flex flex-col gap-3">
            <p className="text-xs leading-relaxed text-neutral-300">
              {analysis.overallSummary}
            </p>

            {analysis.mistakes.length === 0 ? (
              <p className="text-xs text-neutral-500">
                No structured mistake items returned.
              </p>
            ) : (
              analysis.mistakes.map((m, i) => {
                const meta = CATEGORY_META[m.category] || CATEGORY_META.logic;
                const isExpanded = Boolean(expandedMistakes[i]);
                return (
                  <div
                    key={i}
                    className={`flex flex-col gap-2 rounded-md border p-3 transition ${
                      m.mastered
                        ? "border-lc-green/25 bg-lc-bg/60 opacity-75"
                        : "border-lc-border bg-lc-bg"
                    }`}
                  >
                    {/* TL;DR Header: Tag + Title + Got it toggle */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            m.mastered
                              ? "text-neutral-400 line-through"
                              : "text-neutral-100"
                          }`}
                        >
                          {m.title}
                        </span>
                      </div>
                      <button
                        onClick={() => void onToggleMastered(problem.slug, i)}
                        title={m.mastered ? "Mark as still fuzzy" : "Mark as got it"}
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                          m.mastered
                            ? "border-lc-green/40 bg-lc-green/15 text-lc-green"
                            : "border-lc-border bg-lc-card text-neutral-400 hover:border-lc-green/40 hover:text-lc-green"
                        }`}
                      >
                        {m.mastered ? "Got it ✓" : "Mark fixed"}
                      </button>
                    </div>

                    {/* 1-line Rule to remember (always visible for 10-second scan) */}
                    <div className="rounded border border-lc-green/25 bg-lc-green/10 px-2.5 py-2 text-[11px] leading-relaxed text-emerald-200">
                      <span className="font-semibold text-lc-green">Rule: </span>
                      {m.ruleToRemember}
                    </div>

                    {/* Progressive Disclosure: Read why toggle */}
                    <button
                      onClick={() => toggleExpanded(i)}
                      className="flex w-fit items-center gap-1 text-[11px] text-neutral-400 transition hover:text-neutral-200"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="h-3 w-3" />
                          Hide details
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3 w-3" />
                          Read why
                        </>
                      )}
                    </button>

                    {isExpanded && (
                      <div className="flex flex-col gap-2 border-t border-lc-border pt-2">
                        <p className="text-xs leading-relaxed text-neutral-300">
                          {m.explanation}
                        </p>
                        <div className="rounded bg-lc-card p-2 text-[11px] leading-relaxed text-neutral-300">
                          <span className="font-semibold text-neutral-100">
                            Concept to strengthen:{" "}
                          </span>
                          {m.shallowConcept}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {failedAttempts.length > 0 && (
              <div className="flex gap-2">
                <button
                  onClick={onDownloadNotes}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-lc-amber px-2.5 py-1.5 text-[11px] font-semibold text-neutral-950 transition hover:bg-amber-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Notes (.md)
                </button>
                <button
                  onClick={() =>
                    handleAnalysis(problem.solved ? "accepted" : "manual")
                  }
                  disabled={analysisLoading}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-lc-border px-2.5 py-1.5 text-[11px] text-neutral-400 transition hover:border-neutral-500 hover:text-neutral-200 disabled:opacity-60"
                >
                  {analysisLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                  Re-run
                </button>
              </div>
            )}
          </div>
        ) : problem.solved ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs leading-relaxed text-neutral-400">
              {failedAttempts.length > 0
                ? "Problem solved! Ready to analyze your failed attempts and extract your conceptual blind spots."
                : "Solved on the first try — no failed attempts to analyze."}
            </p>
            {failedAttempts.length > 0 && (
              <button
                onClick={() => handleAnalysis("accepted")}
                disabled={analysisLoading}
                className="flex items-center justify-center gap-1.5 rounded-md bg-lc-amber px-3 py-1.5 text-xs font-semibold text-neutral-950 transition hover:bg-amber-400 disabled:opacity-60"
              >
                {analysisLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Analyze My Mistakes
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <p className="text-xs leading-relaxed text-neutral-400">
              Locked to protect your learning. Solve the problem to auto-unlock —
              or manually unlock below if you’re done trying.
            </p>

            {failedAttempts.length === 0 ? (
              <p className="text-[11px] text-neutral-500">
                Submit at least one attempt on LeetCode first.
              </p>
            ) : !confirmManualUnlock ? (
              <button
                onClick={() => setConfirmManualUnlock(true)}
                disabled={analysisLoading}
                className="flex items-center justify-center gap-1.5 rounded-md border border-lc-border bg-lc-elevated px-3 py-1.5 text-xs font-medium text-neutral-200 transition hover:border-neutral-500 disabled:opacity-60"
              >
                <Unlock className="h-3.5 w-3.5 text-lc-amber" />
                Give up &amp; Unlock Analysis
              </button>
            ) : (
              <div className="flex flex-col gap-2 rounded-md border border-lc-amber/40 bg-lc-amber/10 p-2.5">
                <p className="text-[11px] leading-relaxed text-amber-200">
                  Sure you want to unlock full analysis before solving? (Still strictly no code.)
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAnalysis("manual")}
                    disabled={analysisLoading}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-lc-amber px-2.5 py-1.5 text-xs font-semibold text-neutral-950 transition hover:bg-amber-400 disabled:opacity-60"
                  >
                    {analysisLoading && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Yes, unlock
                  </button>
                  <button
                    onClick={() => setConfirmManualUnlock(false)}
                    disabled={analysisLoading}
                    className="rounded-md border border-lc-border px-2.5 py-1.5 text-xs text-neutral-300 transition hover:bg-lc-elevated"
                  >
                    Keep trying
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Follow-up No-Code Chat (only when analysis is unlocked) */}
      {analysis && (
        <section className="flex flex-col gap-2.5 rounded-lg border border-lc-border bg-lc-card p-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-200">
            <MessageSquare className="h-3.5 w-3.5 text-lc-amber" />
            Follow-up Chat (No Code)
          </div>

          {chats.length === 0 ? (
            <p className="text-[11px] leading-relaxed text-neutral-500">
              Ask any follow-up about the concepts above — e.g. “walk through the
              failing case in words” or “why can’t sorting preserve duplicates?”
            </p>
          ) : (
            <div className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
              {chats.map((msg) => (
                <div
                  key={msg.id}
                  className={`whitespace-pre-wrap rounded-md px-2.5 py-2 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "ml-6 bg-lc-elevated text-neutral-100"
                      : "mr-3 border border-lc-border bg-lc-bg text-neutral-300"
                  }`}
                >
                  {msg.role === "assistant"
                    ? renderFormattedText(msg.content)
                    : msg.content}
                </div>
              ))}
              {chatLoading && (
                <div className="mr-3 flex items-center gap-1.5 rounded-md border border-lc-border bg-lc-bg px-2.5 py-2 text-xs text-neutral-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Thinking (no code)...
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleChatSubmit} className="flex gap-1.5">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask a conceptual follow-up..."
              disabled={chatLoading}
              className="flex-1 rounded-md border border-lc-border bg-lc-bg px-2.5 py-1.5 text-xs text-neutral-100 placeholder-neutral-500 outline-none focus:border-lc-amber/70 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              title="Send"
              className="flex items-center justify-center rounded-md bg-lc-amber px-2.5 py-1.5 text-neutral-950 transition hover:bg-amber-400 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      )}

      {/* Collapsible Attempt History */}
      <section className="rounded-lg border border-lc-border bg-lc-card">
        <button
          onClick={() => setShowAttempts((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-medium text-neutral-300 hover:text-neutral-100"
        >
          <span>Attempt History ({attempts.length})</span>
          {showAttempts ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showAttempts && (
          <div className="flex flex-col gap-2 border-t border-lc-border p-3">
            {[...attempts].reverse().map((a) => {
              const accepted = a.verdict.trim().toLowerCase() === "accepted";
              return (
                <div
                  key={a.id}
                  className="flex flex-col gap-1 rounded-md border border-lc-border bg-lc-bg p-2 text-[11px]"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-medium ${
                        accepted ? "text-lc-green" : "text-lc-red"
                      }`}
                    >
                      {a.verdict}
                    </span>
                    <span className="text-neutral-500">{a.language}</span>
                  </div>
                  {a.failingInput && (
                    <div className="truncate text-neutral-400">
                      Input: <span className="text-neutral-200">{a.failingInput}</span>
                    </div>
                  )}
                  {a.errorMessage && (
                    <div className="line-clamp-2 text-rose-300/80">
                      {a.errorMessage}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
