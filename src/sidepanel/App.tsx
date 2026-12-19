import { BarChart3, BookOpen, Settings } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  buildCheatSheetExport,
  buildMarkdownExport,
  buildProblemMarkdownExport,
} from "../shared/export";
import type {
  AnalysisRecord,
  AttemptRecord,
  ChatMessage,
  HintEntry,
  ProblemRecord,
  RuntimeMessage,
} from "../shared/types";
import { InsightsView } from "./components/InsightsView";
import { QuestionList } from "./components/QuestionList";
import { QuestionView } from "./components/QuestionView";
import { SettingsView } from "./components/SettingsView";

type Tab = "questions" | "insights" | "settings";

interface AppData {
  problems: ProblemRecord[];
  attempts: AttemptRecord[];
  hints: HintEntry[];
  analyses: AnalysisRecord[];
  chats: ChatMessage[];
}

const EMPTY_DATA: AppData = {
  problems: [],
  attempts: [],
  hints: [],
  analyses: [],
  chats: [],
};

export default function App() {
  const [tab, setTab] = useState<Tab>("questions");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [data, setData] = useState<AppData>(EMPTY_DATA);

  const loadData = useCallback(async () => {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: "GET_ALL_DATA",
      } satisfies RuntimeMessage)) as { ok?: boolean; data?: AppData };
      if (res?.ok && res.data) {
        setData({ ...EMPTY_DATA, ...res.data });
      }
    } catch {
      // Extension context may be reloading
    }
  }, []);

  useEffect(() => {
    void loadData();

    const listener = (message: RuntimeMessage) => {
      if (message?.type === "DATA_UPDATED") {
        void loadData();
      }
    };
    chrome.runtime?.onMessage.addListener(listener);
    return () => chrome.runtime?.onMessage.removeListener(listener);
  }, [loadData]);

  async function handleRequestHint(problemSlug: string, level: 1 | 2) {
    const res = (await chrome.runtime.sendMessage({
      type: "REQUEST_HINT",
      problemSlug,
      level,
    } satisfies RuntimeMessage)) as { ok?: boolean; error?: string };

    if (!res?.ok) {
      throw new Error(res?.error || "Failed to generate hint.");
    }
    await loadData();
  }

  async function handleRunAnalysis(
    problemSlug: string,
    unlockedBy: "accepted" | "manual"
  ) {
    const res = (await chrome.runtime.sendMessage({
      type: "RUN_ANALYSIS",
      problemSlug,
      unlockedBy,
    } satisfies RuntimeMessage)) as { ok?: boolean; error?: string };

    if (!res?.ok) {
      throw new Error(res?.error || "Failed to analyze mistakes.");
    }
    await loadData();
  }

  async function handleSendChat(problemSlug: string, message: string) {
    const res = (await chrome.runtime.sendMessage({
      type: "FOLLOWUP_CHAT",
      problemSlug,
      message,
    } satisfies RuntimeMessage)) as { ok?: boolean; error?: string };

    if (!res?.ok) {
      throw new Error(res?.error || "Failed to send message.");
    }
    await loadData();
  }

  async function handleToggleMastered(problemSlug: string, mistakeIndex: number) {
    const res = (await chrome.runtime.sendMessage({
      type: "TOGGLE_MISTAKE_MASTERED",
      problemSlug,
      mistakeIndex,
    } satisfies RuntimeMessage)) as { ok?: boolean; error?: string };

    if (!res?.ok) {
      throw new Error(res?.error || "Failed to update mistake status.");
    }
    await loadData();
  }

  function downloadMarkdown(filename: string, content: string) {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportMarkdown() {
    const md = buildMarkdownExport(data);
    downloadMarkdown(
      `uncracked-all-notes-${new Date().toISOString().slice(0, 10)}.md`,
      md
    );
  }

  function handleExportCheatSheet() {
    const md = buildCheatSheetExport(data);
    downloadMarkdown(
      `uncracked-cheatsheet-${new Date().toISOString().slice(0, 10)}.md`,
      md
    );
  }

  function handleDownloadProblemNotes(problem: ProblemRecord) {
    const md = buildProblemMarkdownExport({
      problem,
      attempts: data.attempts.filter((a) => a.problemSlug === problem.slug),
      hints: data.hints.filter((h) => h.problemSlug === problem.slug),
      analysis: data.analyses.find((a) => a.problemSlug === problem.slug),
      chats: data.chats.filter((c) => c.problemSlug === problem.slug),
    });
    downloadMarkdown(`${problem.slug}-uncracked-notes.md`, md);
  }

  const selectedProblem = selectedSlug
    ? data.problems.find((p) => p.slug === selectedSlug)
    : undefined;

  return (
    <div className="flex min-h-screen flex-col bg-lc-bg text-neutral-100">
      {/* Top Bar — LeetCode-inspired compact tab bar */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-lc-border bg-lc-card px-3 py-2">
        <div className="flex items-center gap-2">
          <img
            src="/icons/icon48.png"
            alt="Uncracked"
            className="h-5 w-5 shrink-0 object-contain"
          />
          <h1 className="text-sm font-semibold tracking-tight text-neutral-100">
            Uncracked
          </h1>
          <span className="rounded-full bg-lc-bg px-2 py-0.5 text-[10px] font-medium text-neutral-400 ring-1 ring-lc-border">
            no-code
          </span>
        </div>

        <nav className="flex items-center gap-1">
          <button
            onClick={() => {
              setTab("questions");
              setSelectedSlug(null);
            }}
            title="Questions"
            className={`rounded-md p-1.5 transition ${
              tab === "questions"
                ? "bg-lc-elevated text-lc-amber"
                : "text-neutral-500 hover:text-neutral-200"
            }`}
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <button
            onClick={() => setTab("insights")}
            title="Insights"
            className={`rounded-md p-1.5 transition ${
              tab === "insights"
                ? "bg-lc-elevated text-lc-amber"
                : "text-neutral-500 hover:text-neutral-200"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setTab("settings")}
            title="Settings"
            className={`rounded-md p-1.5 transition ${
              tab === "settings"
                ? "bg-lc-elevated text-lc-amber"
                : "text-neutral-500 hover:text-neutral-200"
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {tab === "questions" && selectedProblem ? (
          <QuestionView
            problem={selectedProblem}
            attempts={data.attempts.filter(
              (a) => a.problemSlug === selectedProblem.slug
            )}
            hints={data.hints.filter(
              (h) => h.problemSlug === selectedProblem.slug
            )}
            analysis={data.analyses.find(
              (a) => a.problemSlug === selectedProblem.slug
            )}
            chats={data.chats.filter(
              (c) => c.problemSlug === selectedProblem.slug
            )}
            onBack={() => setSelectedSlug(null)}
            onRequestHint={handleRequestHint}
            onRunAnalysis={handleRunAnalysis}
            onSendChat={handleSendChat}
            onToggleMastered={handleToggleMastered}
            onDownloadNotes={() => handleDownloadProblemNotes(selectedProblem)}
          />
        ) : tab === "questions" ? (
          <QuestionList
            problems={data.problems}
            attempts={data.attempts}
            analyses={data.analyses}
            onSelect={(slug) => setSelectedSlug(slug)}
          />
        ) : tab === "insights" ? (
          <InsightsView
            problems={data.problems}
            analyses={data.analyses}
            onExportCheatSheet={handleExportCheatSheet}
          />
        ) : (
          <SettingsView onExportMarkdown={handleExportMarkdown} />
        )}
      </main>
    </div>
  );
}
