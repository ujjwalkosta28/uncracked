import { AlertTriangle, Check, Download, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { isLocalhostUrl, validateEndpointUrl } from "../../shared/security";
import {
  DEFAULT_SETTINGS,
  PROVIDER_PRESETS,
  type AISettings,
} from "../../shared/types";

interface SettingsViewProps {
  onExportMarkdown: () => void;
}

const SETTINGS_KEY = "uncracked_settings";
const SESSION_KEYS_KEY = "uncracked_session_keys";

export function SettingsView({ onExportMarkdown }: SettingsViewProps) {
  const [settings, setSettings] = useState<AISettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const localRes = await chrome.storage?.local.get(SETTINGS_KEY);
      const stored: AISettings = {
        ...DEFAULT_SETTINGS,
        ...(localRes?.[SETTINGS_KEY] || {}),
      };

      let keysMap = { ...(stored.apiKeys || {}) };
      if (stored.sessionOnlyKey && chrome.storage?.session) {
        const sessRes = await chrome.storage.session.get(SESSION_KEYS_KEY);
        keysMap = { ...keysMap, ...(sessRes?.[SESSION_KEYS_KEY] || {}) };
      }

      const activeKey = keysMap[stored.provider] ?? stored.apiKey ?? "";
      setSettings({ ...stored, apiKeys: keysMap, apiKey: activeKey });
    }
    void load();
  }, []);

  function handleProviderChange(provider: AISettings["provider"]) {
    setError(null);
    setSettings((s) => {
      const keysMap = { ...(s.apiKeys || {}), [s.provider]: s.apiKey };
      const nextKey = keysMap[provider] || "";
      if (provider === "custom") {
        return { ...s, provider, apiKeys: keysMap, apiKey: nextKey };
      }
      const preset = PROVIDER_PRESETS[provider];
      return {
        ...s,
        provider,
        baseUrl: preset.baseUrl,
        model: preset.defaultModel,
        apiKeys: keysMap,
        apiKey: nextKey,
      };
    });
  }

  function handleBaseUrlChange(nextUrl: string) {
    setError(null);
    setSettings((s) => {
      let clearKey = false;
      try {
        const prevHost = new URL(s.baseUrl).hostname;
        const nextHost = new URL(nextUrl).hostname;
        if (prevHost && nextHost && prevHost !== nextHost) {
          clearKey = true;
        }
      } catch {
        // Ignore partial URLs while typing
      }
      return {
        ...s,
        baseUrl: nextUrl,
        apiKey: clearKey ? "" : s.apiKey,
      };
    });
  }

  async function handleSave() {
    setError(null);
    const check = validateEndpointUrl(settings.baseUrl);
    if (!check.valid || !check.normalized) {
      setError(check.error || "Invalid Base URL.");
      return;
    }

    const keysMap: Partial<Record<AISettings["provider"], string>> = {
      ...(settings.apiKeys || {}),
      [settings.provider]: settings.apiKey.trim(),
    };

    if (settings.sessionOnlyKey && chrome.storage?.session) {
      await chrome.storage.session.set({ [SESSION_KEYS_KEY]: keysMap });
      await chrome.storage.local.set({
        [SETTINGS_KEY]: {
          ...settings,
          baseUrl: check.normalized,
          apiKey: "",
          apiKeys: {},
        },
      });
    } else {
      if (chrome.storage?.session) {
        await chrome.storage.session.remove(SESSION_KEYS_KEY).catch(() => {});
      }
      await chrome.storage.local.set({
        [SETTINGS_KEY]: {
          ...settings,
          baseUrl: check.normalized,
          apiKey: settings.apiKey.trim(),
          apiKeys: keysMap,
        },
      });
    }

    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  const keyOptional =
    settings.provider === "ollama" || isLocalhostUrl(settings.baseUrl);

  return (
    <div className="flex flex-col gap-3 p-3 pb-8">
      <section className="flex flex-col gap-3 rounded-lg border border-lc-border bg-lc-card p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-medium text-neutral-200">AI Provider (BYOK)</h3>
          <span className="flex items-center gap-1 text-[10px] text-lc-green">
            <ShieldCheck className="h-3 w-3" />
            Per-provider isolated
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-neutral-400">
          Keys are stored per provider so switching endpoints never leaks an old
          key. Remote endpoints require HTTPS.
        </p>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-lc-red/30 bg-lc-red/10 p-2 text-[11px] text-rose-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lc-red" />
            <span>{error}</span>
          </div>
        )}

        <label className="flex flex-col gap-1 text-[11px] text-neutral-400">
          Provider
          <select
            value={settings.provider}
            onChange={(e) =>
              handleProviderChange(e.target.value as AISettings["provider"])
            }
            className="rounded-md border border-lc-border bg-lc-bg px-2.5 py-1.5 text-xs text-neutral-100 outline-none focus:border-lc-amber/70"
          >
            <option value="gemini">{PROVIDER_PRESETS.gemini.label}</option>
            <option value="groq">{PROVIDER_PRESETS.groq.label}</option>
            <option value="openai">{PROVIDER_PRESETS.openai.label}</option>
            <option value="ollama">{PROVIDER_PRESETS.ollama.label}</option>
            <option value="custom">Custom OpenAI-compatible</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-[11px] text-neutral-400">
          Base URL
          <input
            type="text"
            value={settings.baseUrl}
            onChange={(e) => handleBaseUrlChange(e.target.value)}
            className="rounded-md border border-lc-border bg-lc-bg px-2.5 py-1.5 text-xs text-neutral-100 outline-none focus:border-lc-amber/70"
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] text-neutral-400">
          Model
          <input
            type="text"
            value={settings.model}
            onChange={(e) => setSettings({ ...settings, model: e.target.value })}
            className="rounded-md border border-lc-border bg-lc-bg px-2.5 py-1.5 text-xs text-neutral-100 outline-none focus:border-lc-amber/70"
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] text-neutral-400">
          API Key ({settings.provider}){keyOptional ? " — optional for local" : ""}
          <input
            type="password"
            value={settings.apiKey}
            onChange={(e) => setSettings({ ...settings, apiKey: e.target.value })}
            placeholder={
              keyOptional ? "Not required for local Ollama" : `Paste your ${settings.provider} API key`
            }
            className="rounded-md border border-lc-border bg-lc-bg px-2.5 py-1.5 text-xs text-neutral-100 placeholder-neutral-600 outline-none focus:border-lc-amber/70"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-lc-border bg-lc-bg px-2.5 py-2 text-xs text-neutral-300">
          <div className="flex flex-col">
            <span>Auto-analyze on Accepted</span>
            <span className="text-[10px] text-neutral-500">
              Sends failed &amp; accepted code to your AI automatically on solve
            </span>
          </div>
          <input
            type="checkbox"
            checked={settings.autoAnalyzeOnAccept}
            onChange={(e) =>
              setSettings({ ...settings, autoAnalyzeOnAccept: e.target.checked })
            }
            className="h-3.5 w-3.5 shrink-0 accent-[#ffa116]"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-lc-border bg-lc-bg px-2.5 py-2 text-xs text-neutral-300">
          <div className="flex flex-col">
            <span>Session-only key</span>
            <span className="text-[10px] text-neutral-500">
              Clears API key when you close the browser
            </span>
          </div>
          <input
            type="checkbox"
            checked={Boolean(settings.sessionOnlyKey)}
            onChange={(e) =>
              setSettings({ ...settings, sessionOnlyKey: e.target.checked })
            }
            className="h-3.5 w-3.5 shrink-0 accent-[#ffa116]"
          />
        </label>

        <button
          onClick={handleSave}
          className="flex items-center justify-center gap-1.5 rounded-md bg-lc-amber px-3 py-1.5 text-xs font-semibold text-neutral-950 transition hover:bg-amber-400"
        >
          {saved ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Saved
            </>
          ) : (
            "Save Settings"
          )}
        </button>
      </section>

      <section className="flex flex-col gap-2.5 rounded-lg border border-lc-border bg-lc-card p-3">
        <h3 className="text-xs font-medium text-neutral-200">Export All Notes</h3>
        <p className="text-[11px] leading-relaxed text-neutral-400">
          Download your entire conceptual mistake journal as a clean Markdown
          file for Notion, Obsidian, or GitHub.
        </p>
        <button
          onClick={onExportMarkdown}
          className="flex items-center justify-center gap-1.5 rounded-md border border-lc-border bg-lc-elevated px-3 py-1.5 text-xs font-medium text-neutral-100 transition hover:border-neutral-500"
        >
          <Download className="h-3.5 w-3.5" />
          Export All Markdown (.md)
        </button>
      </section>
    </div>
  );
}
