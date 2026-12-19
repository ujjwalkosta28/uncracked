import { Check, Download } from "lucide-react";
import { useEffect, useState } from "react";
import {
  DEFAULT_SETTINGS,
  PROVIDER_PRESETS,
  type AISettings,
} from "../../shared/types";

interface SettingsViewProps {
  onExportMarkdown: () => void;
}

const SETTINGS_KEY = "uncracked_settings";

export function SettingsView({ onExportMarkdown }: SettingsViewProps) {
  const [settings, setSettings] = useState<AISettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    chrome.storage?.local.get(SETTINGS_KEY).then((res) => {
      if (res[SETTINGS_KEY]) {
        setSettings({ ...DEFAULT_SETTINGS, ...res[SETTINGS_KEY] });
      }
    });
  }, []);

  function handleProviderChange(provider: AISettings["provider"]) {
    if (provider === "custom") {
      setSettings((s) => ({ ...s, provider }));
      return;
    }
    const preset = PROVIDER_PRESETS[provider];
    setSettings((s) => ({
      ...s,
      provider,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
    }));
  }

  async function handleSave() {
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  const keyOptional =
    settings.provider === "ollama" ||
    settings.baseUrl.includes("localhost") ||
    settings.baseUrl.includes("127.0.0.1");

  return (
    <div className="flex flex-col gap-3 p-3 pb-8">
      <section className="flex flex-col gap-3 rounded-lg border border-lc-border bg-lc-card p-3">
        <h3 className="text-xs font-medium text-neutral-200">AI Provider (BYOK)</h3>
        <p className="text-[11px] leading-relaxed text-neutral-400">
          Your key stays locally inside your browser storage — never sent to any
          third-party backend.
        </p>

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
            onChange={(e) => setSettings({ ...settings, baseUrl: e.target.value })}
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
          API Key {keyOptional && "(optional for local Ollama)"}
          <input
            type="password"
            value={settings.apiKey}
            onChange={(e) => setSettings({ ...settings, apiKey: e.target.value })}
            placeholder={keyOptional ? "Not required for Ollama" : "Paste your API key"}
            className="rounded-md border border-lc-border bg-lc-bg px-2.5 py-1.5 text-xs text-neutral-100 placeholder-neutral-600 outline-none focus:border-lc-amber/70"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between rounded-md border border-lc-border bg-lc-bg px-2.5 py-2 text-xs text-neutral-300">
          <span>Auto-analyze on Accepted</span>
          <input
            type="checkbox"
            checked={settings.autoAnalyzeOnAccept}
            onChange={(e) =>
              setSettings({ ...settings, autoAnalyzeOnAccept: e.target.checked })
            }
            className="h-3.5 w-3.5 accent-[#ffa116]"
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
        <h3 className="text-xs font-medium text-neutral-200">Export Notes</h3>
        <p className="text-[11px] leading-relaxed text-neutral-400">
          Download your entire conceptual mistake journal as a clean Markdown
          file for Notion, Obsidian, or GitHub.
        </p>
        <button
          onClick={onExportMarkdown}
          className="flex items-center justify-center gap-1.5 rounded-md border border-lc-border bg-lc-elevated px-3 py-1.5 text-xs font-medium text-neutral-100 transition hover:border-neutral-500"
        >
          <Download className="h-3.5 w-3.5" />
          Export Markdown (.md)
        </button>
      </section>
    </div>
  );
}
