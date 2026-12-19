import {
  getAllData,
  getAnalysis,
  getAttemptsByProblem,
  getChatsByProblem,
  getProblem,
  saveAnalysis,
  saveAttempt,
  saveChatMessage,
  saveHint,
  upsertProblem,
} from "../shared/db";
import {
  isLocalhostUrl,
  isTrustedLeetCodeSender,
  sanitizeProblemMetaPayload,
  sanitizeSubmissionPayload,
} from "../shared/security";
import {
  DEFAULT_SETTINGS,
  type AISettings,
  type AnalysisRecord,
  type AttemptRecord,
  type ChatMessage,
  type HintEntry,
  type ProblemRecord,
  type RuntimeMessage,
  type SubmissionCapturedPayload,
} from "../shared/types";
import { callLLM } from "./ai";
import {
  sanitizeAnalysisResponse,
  sanitizeChatResponse,
  sanitizeHintResponse,
} from "./guardrails";
import {
  buildAnalysisPrompt,
  buildFollowUpPrompt,
  buildHintPrompt,
} from "./prompts";

const SETTINGS_KEY = "uncracked_settings";
const SESSION_KEYS_KEY = "uncracked_session_keys";

// Hold browsed problem metadata in memory only — do NOT list a problem until a real submission arrives.
const metaCacheBySlug = new Map<string, Partial<ProblemRecord> & { slug: string }>();

async function getSettings(): Promise<AISettings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  const base: AISettings = { ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
  let keysMap = { ...(base.apiKeys || {}) };

  if (base.sessionOnlyKey && chrome.storage?.session) {
    const sess = await chrome.storage.session.get(SESSION_KEYS_KEY);
    keysMap = { ...keysMap, ...(sess?.[SESSION_KEYS_KEY] || {}) };
  }

  const activeKey = keysMap[base.provider] ?? base.apiKey ?? "";
  return { ...base, apiKeys: keysMap, apiKey: activeKey };
}

// Safe launcher: Side Panel in normal browser windows, floating popup in standalone Web App windows
// (works around Brave/Chromium SIGTRAP crash when opening sidePanel in --app / PWA windows).
chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});

// Auto-inject watcher scripts into already-open LeetCode tabs whenever Uncracked is installed or reloaded,
// so the user does NOT have to manually press F5 on existing tabs.
async function injectIntoOpenLeetCodeTabs(): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({ url: "https://leetcode.com/problems/*" });
    for (const tab of tabs) {
      if (tab.id === undefined) continue;
      await chrome.scripting
        .executeScript({
          target: { tabId: tab.id },
          files: ["interceptor.js"],
          world: "MAIN",
        })
        .catch(() => {});
      await chrome.scripting
        .executeScript({
          target: { tabId: tab.id },
          files: ["content.js"],
        })
        .catch(() => {});
    }
  } catch {
    // Non-fatal
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void injectIntoOpenLeetCodeTabs();
});

chrome.runtime.onStartup?.addListener(() => {
  void injectIntoOpenLeetCodeTabs();
});

chrome.action.onClicked.addListener(async (tab) => {
  try {
    const win = tab.windowId !== undefined ? await chrome.windows.get(tab.windowId) : undefined;
    if (win?.type === "normal" && chrome.sidePanel?.open && tab.windowId !== undefined) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      return;
    }
  } catch {
    // Fall back to safe popup window below
  }

  await chrome.windows.create({
    url: chrome.runtime.getURL("src/sidepanel/index.html"),
    type: "popup",
    width: 400,
    height: 760,
  });
});

function notifyUI(problemSlug?: string): void {
  chrome.runtime
    .sendMessage({ type: "DATA_UPDATED", problemSlug } satisfies RuntimeMessage)
    .catch(() => {
      // Side panel might be closed; ignore.
    });
}

function isAccepted(verdict: string): boolean {
  return verdict.trim().toLowerCase() === "accepted";
}

function hasAIConfigured(settings: AISettings): boolean {
  const isLocal =
    settings.provider === "ollama" || isLocalhostUrl(settings.baseUrl);
  return isLocal || settings.apiKey.trim().length > 0;
}

async function handleSubmissionCaptured(payload: SubmissionCapturedPayload): Promise<void> {
  const accepted = isAccepted(payload.verdict);
  const cachedMeta = metaCacheBySlug.get(payload.problemSlug);

  await upsertProblem({
    slug: payload.problemSlug,
    title: payload.title || cachedMeta?.title,
    difficulty: payload.difficulty || cachedMeta?.difficulty,
    topicTags:
      payload.topicTags && payload.topicTags.length > 0
        ? payload.topicTags
        : cachedMeta?.topicTags,
    description: payload.description || cachedMeta?.description,
    solved: accepted,
    lastActivityAt: payload.timestamp,
  });

  const attempt: AttemptRecord = {
    id: `${payload.problemSlug}-${payload.timestamp}-${Math.random().toString(36).slice(2, 7)}`,
    problemSlug: payload.problemSlug,
    timestamp: payload.timestamp,
    language: payload.language,
    code: payload.code,
    verdict: payload.verdict,
    failingInput: payload.failingInput,
    expectedOutput: payload.expectedOutput,
    actualOutput: payload.actualOutput,
    errorMessage: payload.errorMessage,
    totalCorrect: payload.totalCorrect,
    totalTestcases: payload.totalTestcases,
  };

  await saveAttempt(attempt);
  notifyUI(payload.problemSlug);

  // Option A: auto-unlock & run full conceptual analysis ONLY after Accepted
  if (accepted) {
    const settings = await getSettings();
    if (!settings.autoAnalyzeOnAccept || !hasAIConfigured(settings)) return;

    const attempts = await getAttemptsByProblem(payload.problemSlug);
    const failed = attempts.filter((a) => !isAccepted(a.verdict));
    if (failed.length === 0) return;

    await runAnalysis(payload.problemSlug, "accepted").catch(() => {
      // User can retry from the Side Panel if the network/key failed.
    });
  }
}

async function requestHint(problemSlug: string, level: 1 | 2): Promise<HintEntry> {
  const settings = await getSettings();
  const problem = await getProblem(problemSlug);
  if (!problem) {
    throw new Error("Problem not found yet. Submit once on LeetCode first.");
  }

  const attempts = await getAttemptsByProblem(problemSlug);
  const latestFailed = [...attempts].reverse().find((a) => !isAccepted(a.verdict));

  const prompt = buildHintPrompt(problem, latestFailed, level);
  const raw = await callLLM(settings, prompt);
  const text = sanitizeHintResponse(raw);

  const entry: HintEntry = {
    id: `${problemSlug}-hint-${level}-${Date.now()}`,
    problemSlug,
    level,
    text,
    createdAt: Date.now(),
  };

  await saveHint(entry);
  notifyUI(problemSlug);
  return entry;
}

async function runAnalysis(
  problemSlug: string,
  unlockedBy: "accepted" | "manual"
): Promise<AnalysisRecord> {
  const settings = await getSettings();
  const problem = await getProblem(problemSlug);
  if (!problem) {
    throw new Error("Problem not found yet.");
  }

  const attempts = await getAttemptsByProblem(problemSlug);
  const failed = attempts.filter((a) => !isAccepted(a.verdict));
  const accepted = [...attempts].reverse().find((a) => isAccepted(a.verdict));

  if (failed.length === 0) {
    throw new Error("No failed attempts recorded for this problem yet.");
  }

  const prompt = buildAnalysisPrompt(problem, failed, accepted);
  const raw = await callLLM(settings, prompt);
  const parsed = sanitizeAnalysisResponse(raw);

  const analysis: AnalysisRecord = {
    problemSlug,
    unlockedBy,
    createdAt: Date.now(),
    attemptCountAnalyzed: failed.length,
    overallSummary: parsed.overallSummary,
    mistakes: parsed.mistakes,
  };

  await saveAnalysis(analysis);
  notifyUI(problemSlug);
  return analysis;
}

async function handleFollowUpChat(
  problemSlug: string,
  userText: string
): Promise<ChatMessage> {
  const trimmed = userText.trim();
  if (!trimmed) {
    throw new Error("Type a question first.");
  }

  const settings = await getSettings();
  const [problem, analysis, attempts, history] = await Promise.all([
    getProblem(problemSlug),
    getAnalysis(problemSlug),
    getAttemptsByProblem(problemSlug),
    getChatsByProblem(problemSlug),
  ]);

  if (!problem || !analysis) {
    throw new Error("Unlock conceptual analysis before starting a follow-up chat.");
  }

  const failed = attempts.filter((a) => !isAccepted(a.verdict));

  const userMsg: ChatMessage = {
    id: `${problemSlug}-chat-u-${Date.now()}`,
    problemSlug,
    role: "user",
    content: trimmed,
    createdAt: Date.now(),
  };
  await saveChatMessage(userMsg);
  notifyUI(problemSlug);

  const prompt = buildFollowUpPrompt(problem, analysis, failed, history, trimmed);
  const raw = await callLLM(settings, prompt);
  const cleaned = sanitizeChatResponse(raw);

  const assistantMsg: ChatMessage = {
    id: `${problemSlug}-chat-a-${Date.now() + 1}`,
    problemSlug,
    role: "assistant",
    content: cleaned,
    createdAt: Date.now() + 1,
  };
  await saveChatMessage(assistantMsg);
  notifyUI(problemSlug);
  return assistantMsg;
}

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, sender, sendResponse) => {
    (async () => {
      try {
        switch (message.type) {
          case "PROBLEM_META": {
            if (!isTrustedLeetCodeSender(sender.tab?.url)) {
              sendResponse({ ok: false, error: "Untrusted sender." });
              return;
            }
            const cleanMeta = sanitizeProblemMetaPayload(message.payload);
            if (!cleanMeta) {
              sendResponse({ ok: false, error: "Invalid problem metadata." });
              return;
            }
            const existing = metaCacheBySlug.get(cleanMeta.slug);
            metaCacheBySlug.set(cleanMeta.slug, {
              ...existing,
              ...cleanMeta,
            });
            // Only enrich the problem in DB if it already exists from a prior submission
            const stored = await getProblem(cleanMeta.slug);
            if (stored) {
              await upsertProblem({ ...cleanMeta, lastActivityAt: stored.lastActivityAt });
              notifyUI(cleanMeta.slug);
            }
            sendResponse({ ok: true });
            return;
          }

          case "SUBMISSION_CAPTURED": {
            if (!isTrustedLeetCodeSender(sender.tab?.url)) {
              sendResponse({ ok: false, error: "Untrusted sender." });
              return;
            }
            const cleanSub = sanitizeSubmissionPayload(message.payload);
            if (!cleanSub) {
              sendResponse({ ok: false, error: "Invalid submission payload." });
              return;
            }
            await handleSubmissionCaptured(cleanSub);
            sendResponse({ ok: true });
            return;
          }

          case "REQUEST_HINT": {
            const hint = await requestHint(message.problemSlug, message.level);
            sendResponse({ ok: true, hint });
            return;
          }

          case "RUN_ANALYSIS": {
            const analysis = await runAnalysis(message.problemSlug, message.unlockedBy);
            sendResponse({ ok: true, analysis });
            return;
          }

          case "FOLLOWUP_CHAT": {
            const reply = await handleFollowUpChat(message.problemSlug, message.message);
            sendResponse({ ok: true, reply });
            return;
          }

          case "TOGGLE_MISTAKE_MASTERED": {
            const analysis = await getAnalysis(message.problemSlug);
            if (!analysis || !analysis.mistakes[message.mistakeIndex]) {
              sendResponse({ ok: false, error: "Mistake not found." });
              return;
            }
            const updatedMistakes = analysis.mistakes.map((m, idx) =>
              idx === message.mistakeIndex ? { ...m, mastered: !m.mastered } : m
            );
            await saveAnalysis({ ...analysis, mistakes: updatedMistakes });
            notifyUI(message.problemSlug);
            sendResponse({ ok: true });
            return;
          }

          case "GET_ALL_DATA": {
            const data = await getAllData();
            sendResponse({ ok: true, data });
            return;
          }

          default:
            sendResponse({ ok: false, error: "Unknown message type" });
        }
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "Unexpected error",
        });
      }
    })();

    return true; // keep message channel open for async response
  }
);
