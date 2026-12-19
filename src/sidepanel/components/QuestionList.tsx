import { CheckCircle2, Clock, Lock, Search, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  AnalysisRecord,
  AttemptRecord,
  MistakeCategory,
  ProblemRecord,
} from "../../shared/types";

interface QuestionListProps {
  problems: ProblemRecord[];
  attempts: AttemptRecord[];
  analyses: AnalysisRecord[];
  onSelect: (slug: string) => void;
}

const CATEGORY_FILTERS: Array<{ value: "all" | MistakeCategory; label: string }> = [
  { value: "all", label: "All" },
  { value: "conceptual_gap", label: "Conceptual" },
  { value: "logic", label: "Logic" },
  { value: "edge_case", label: "Edge Case" },
  { value: "syntax", label: "Syntax" },
  { value: "complexity", label: "Complexity" },
];

const DIFFICULTY_STYLE: Record<ProblemRecord["difficulty"], string> = {
  Easy: "text-lc-green bg-lc-green/10",
  Medium: "text-lc-yellow bg-lc-yellow/10",
  Hard: "text-lc-red bg-lc-red/10",
  Unknown: "text-neutral-400 bg-neutral-500/10",
};

export function QuestionList({
  problems,
  attempts,
  analyses,
  onSelect,
}: QuestionListProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | MistakeCategory>("all");

  const analysisBySlug = useMemo(
    () => new Map(analyses.map((a) => [a.problemSlug, a])),
    [analyses]
  );

  const attemptCountBySlug = useMemo(() => {
    const map = new Map<string, { total: number; failed: number }>();
    for (const a of attempts) {
      const curr = map.get(a.problemSlug) || { total: 0, failed: 0 };
      curr.total += 1;
      if (a.verdict.trim().toLowerCase() !== "accepted") curr.failed += 1;
      map.set(a.problemSlug, curr);
    }
    return map;
  }, [attempts]);

  // Only list problems where at least one real submission exists
  const attemptedProblems = useMemo(
    () => problems.filter((p) => (attemptCountBySlug.get(p.slug)?.total || 0) > 0),
    [problems, attemptCountBySlug]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return attemptedProblems.filter((p) => {
      if (q) {
        const matchTitle = p.title.toLowerCase().includes(q);
        const matchTopic = p.topicTags.some((t) => t.toLowerCase().includes(q));
        if (!matchTitle && !matchTopic) return false;
      }

      if (category !== "all") {
        const analysis = analysisBySlug.get(p.slug);
        if (!analysis || !analysis.mistakes.some((m) => m.category === category)) {
          return false;
        }
      }

      return true;
    });
  }, [attemptedProblems, query, category, analysisBySlug]);

  if (attemptedProblems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="mb-3 rounded-xl border border-lc-border bg-lc-card p-3 text-lc-amber">
          <Clock className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-medium text-neutral-100">No submissions yet</h2>
        <p className="mt-1.5 max-w-[240px] text-xs leading-relaxed text-neutral-400">
          Submit a solution on LeetCode and it will appear here automatically.
          Just browsing won’t clutter your list.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-3">
      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search question or topic..."
          className="w-full rounded-lg border border-lc-border bg-lc-card py-1.5 pl-8 pr-3 text-xs text-neutral-100 placeholder-neutral-500 outline-none transition focus:border-lc-amber/70"
        />
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setCategory(f.value)}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
              category === f.value
                ? "bg-lc-amber text-neutral-950"
                : "border border-lc-border bg-lc-card text-neutral-400 hover:border-neutral-500 hover:text-neutral-200"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Question Cards */}
      <div className="flex flex-col gap-2">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-neutral-500">
            No questions match this filter.
          </p>
        ) : (
          filtered.map((problem) => {
            const counts = attemptCountBySlug.get(problem.slug) || {
              total: 0,
              failed: 0,
            };
            const analysis = analysisBySlug.get(problem.slug);

            return (
              <button
                key={problem.slug}
                onClick={() => onSelect(problem.slug)}
                className="group flex flex-col gap-2 rounded-lg border border-lc-border bg-lc-card p-3 text-left transition hover:border-neutral-500 hover:bg-lc-elevated"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] font-medium leading-snug text-neutral-100 group-hover:text-white">
                    {problem.title}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${DIFFICULTY_STYLE[problem.difficulty]}`}
                  >
                    {problem.difficulty}
                  </span>
                </div>

                {problem.topicTags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {problem.topicTags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-lc-bg px-2 py-0.5 text-[10px] text-neutral-400"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] text-neutral-400">
                  <span className="flex items-center gap-1">
                    {problem.solved ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-lc-green" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 text-lc-yellow" />
                    )}
                    {counts.failed} failed · {counts.total} total
                  </span>

                  {analysis ? (
                    <span className="flex items-center gap-1 text-lc-amber">
                      <Sparkles className="h-3 w-3" />
                      {analysis.mistakes.length} notes
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-neutral-500">
                      <Lock className="h-3 w-3" />
                      Locked
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
