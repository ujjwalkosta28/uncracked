import { BarChart3, FileText } from "lucide-react";
import type {
  AnalysisRecord,
  MistakeCategory,
  ProblemRecord,
} from "../../shared/types";

interface InsightsViewProps {
  problems: ProblemRecord[];
  analyses: AnalysisRecord[];
  onExportCheatSheet: () => void;
}

const LABELS: Record<MistakeCategory, string> = {
  conceptual_gap: "Conceptual Gap",
  logic: "Logic Error",
  edge_case: "Edge Case",
  syntax: "Syntax",
  complexity: "Complexity",
};

const BAR_COLORS: Record<MistakeCategory, string> = {
  conceptual_gap: "bg-lc-red",
  logic: "bg-lc-amber",
  edge_case: "bg-lc-yellow",
  syntax: "bg-sky-400",
  complexity: "bg-purple-400",
};

export function InsightsView({
  problems,
  analyses,
  onExportCheatSheet,
}: InsightsViewProps) {
  const categoryCounts = new Map<MistakeCategory, number>();
  const topicCounts = new Map<string, number>();
  const problemBySlug = new Map(problems.map((p) => [p.slug, p]));

  let totalMistakes = 0;
  let activeMistakes = 0;
  for (const a of analyses) {
    const problem = problemBySlug.get(a.problemSlug);
    for (const m of a.mistakes) {
      totalMistakes += 1;
      if (!m.mastered) activeMistakes += 1;
      categoryCounts.set(m.category, (categoryCounts.get(m.category) || 0) + 1);
      if (problem) {
        for (const tag of problem.topicTags) {
          topicCounts.set(tag, (topicCounts.get(tag) || 0) + 1);
        }
      }
    }
  }

  if (totalMistakes === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="mb-3 rounded-xl border border-lc-border bg-lc-card p-3 text-lc-amber">
          <BarChart3 className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-medium text-neutral-100">No insights yet</h2>
        <p className="mt-1.5 max-w-[230px] text-xs leading-relaxed text-neutral-400">
          Unlock conceptual analysis on a problem to start tracking your recurring
          weak spots.
        </p>
      </div>
    );
  }

  const sortedCategories = (Object.keys(LABELS) as MistakeCategory[])
    .map((cat) => ({ cat, count: categoryCounts.get(cat) || 0 }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);

  const sortedTopics = [...topicCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-lc-border bg-lc-card p-3">
          <span className="text-[11px] text-neutral-400">Problems Analyzed</span>
          <div className="mt-1 text-xl font-semibold text-neutral-100">
            {analyses.length}
          </div>
        </div>
        <div className="rounded-lg border border-lc-border bg-lc-card p-3">
          <span className="text-[11px] text-neutral-400">Still to Review</span>
          <div className="mt-1 text-xl font-semibold text-lc-amber">
            {activeMistakes}
            <span className="ml-1 text-xs font-normal text-neutral-500">
              / {totalMistakes}
            </span>
          </div>
        </div>
      </div>

      <button
        onClick={onExportCheatSheet}
        className="flex items-center justify-center gap-1.5 rounded-lg bg-lc-amber px-3 py-2 text-xs font-semibold text-neutral-950 transition hover:bg-amber-400"
      >
        <FileText className="h-3.5 w-3.5" />
        Download 60-Second Cheat Sheet (.md)
      </button>

      <section className="flex flex-col gap-2.5 rounded-lg border border-lc-border bg-lc-card p-3">
        <h3 className="text-xs font-medium text-neutral-200">Mistake Breakdown</h3>
        {sortedCategories.map(({ cat, count }) => {
          const pct = Math.round((count / totalMistakes) * 100);
          return (
            <div key={cat} className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-neutral-300">{LABELS[cat]}</span>
                <span className="text-neutral-400">
                  {count} ({pct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-lc-bg">
                <div
                  className={`h-full rounded-full ${BAR_COLORS[cat]}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </section>

      {sortedTopics.length > 0 && (
        <section className="flex flex-col gap-2 rounded-lg border border-lc-border bg-lc-card p-3">
          <h3 className="text-xs font-medium text-neutral-200">Top Weak Topics</h3>
          <div className="flex flex-wrap gap-1.5">
            {sortedTopics.map(([topic, count]) => (
              <span
                key={topic}
                className="rounded-full border border-lc-border bg-lc-bg px-2.5 py-1 text-[11px] text-neutral-200"
              >
                {topic} <span className="text-lc-amber">· {count}</span>
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
