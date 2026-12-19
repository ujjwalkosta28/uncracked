export type MistakeCategory =
  | "syntax"
  | "edge_case"
  | "logic"
  | "conceptual_gap"
  | "complexity";

export type Difficulty = "Easy" | "Medium" | "Hard" | "Unknown";

export interface ProblemRecord {
  slug: string;
  title: string;
  difficulty: Difficulty;
  topicTags: string[];
  description?: string;
  solved: boolean;
  lastActivityAt: number;
}

export interface AttemptRecord {
  id: string;
  problemSlug: string;
  timestamp: number;
  language: string;
  code: string;
  verdict: string;
  failingInput?: string;
  expectedOutput?: string;
  actualOutput?: string;
  errorMessage?: string;
  totalCorrect?: number;
  totalTestcases?: number;
}

export interface HintEntry {
  id: string;
  problemSlug: string;
  level: 1 | 2;
  text: string;
  createdAt: number;
}

export interface MistakeItem {
  category: MistakeCategory;
  title: string;
  explanation: string;
  shallowConcept: string;
  ruleToRemember: string;
  mastered?: boolean;
}

export interface AnalysisRecord {
  problemSlug: string;
  unlockedBy: "accepted" | "manual";
  createdAt: number;
  attemptCountAnalyzed: number;
  overallSummary: string;
  mistakes: MistakeItem[];
}

export interface ChatMessage {
  id: string;
  problemSlug: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
}

export interface AISettings {
  provider: "gemini" | "groq" | "openai" | "ollama" | "custom";
  baseUrl: string;
  apiKey: string;
  apiKeys?: Partial<Record<AISettings["provider"], string>>;
  model: string;
  autoAnalyzeOnAccept: boolean;
  sessionOnlyKey?: boolean;
}

export const DEFAULT_SETTINGS: AISettings = {
  provider: "gemini",
  baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
  apiKey: "",
  apiKeys: {},
  model: "gemini-3.8-flash",
  autoAnalyzeOnAccept: false,
  sessionOnlyKey: false,
};

export const PROVIDER_PRESETS: Record<
  Exclude<AISettings["provider"], "custom">,
  { label: string; baseUrl: string; defaultModel: string; keyRequired: boolean }
> = {
  gemini: {
    label: "Google Gemini (Free tier)",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-3.8-flash",
    keyRequired: true,
  },
  groq: {
    label: "Groq (Free & fast)",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "openai/gpt-oss-120b",
    keyRequired: true,
  },
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    keyRequired: true,
  },
  ollama: {
    label: "Ollama (100% local)",
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "qwen2.5-coder:7b",
    keyRequired: false,
  },
};

export interface SubmissionCapturedPayload {
  problemSlug: string;
  title?: string;
  difficulty?: Difficulty;
  topicTags?: string[];
  description?: string;
  language: string;
  code: string;
  verdict: string;
  failingInput?: string;
  expectedOutput?: string;
  actualOutput?: string;
  errorMessage?: string;
  totalCorrect?: number;
  totalTestcases?: number;
  timestamp: number;
}

export type RuntimeMessage =
  | { type: "SUBMISSION_CAPTURED"; payload: SubmissionCapturedPayload }
  | { type: "PROBLEM_META"; payload: Partial<ProblemRecord> & { slug: string } }
  | { type: "REQUEST_HINT"; problemSlug: string; level: 1 | 2 }
  | { type: "RUN_ANALYSIS"; problemSlug: string; unlockedBy: "accepted" | "manual" }
  | { type: "FOLLOWUP_CHAT"; problemSlug: string; message: string }
  | { type: "TOGGLE_MISTAKE_MASTERED"; problemSlug: string; mistakeIndex: number }
  | { type: "GET_ALL_DATA" }
  | { type: "DATA_UPDATED"; problemSlug?: string };
