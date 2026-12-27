import { useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import type { ProviderId } from '../types';

export type GuideTab = 'ai' | 'shortcuts';

interface SetupGuideModalProps {
  initialTab?: GuideTab;
  initialProvider?: ProviderId;
  onClose: () => void;
}

interface GuideEntry {
  id: ProviderId;
  label: string;
  keyUrl: string;
  keyUrlLabel: string;
  envSnippet: string;
  defaultModel: string;
  steps: string[];
}

const GUIDES: GuideEntry[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyUrlLabel: 'aistudio.google.com/apikey',
    envSnippet: 'GEMINI_API_KEY="YOUR_KEY"',
    defaultModel: 'gemini-3.5-flash-lite',
    steps: [
      'Create a key in Google AI Studio.',
      'Set the variable below in .env, Settings > Secrets, or Windows Environment Variables.',
      'Select Gemini in Settings (fastest: audio + text in one step).',
    ],
  },
  {
    id: 'grok',
    label: 'Grok',
    keyUrl: 'https://console.x.ai',
    keyUrlLabel: 'console.x.ai',
    envSnippet: 'XAI_API_KEY="YOUR_KEY"',
    defaultModel: 'grok-3-mini',
    steps: [
      'Create a key in the xAI Console.',
      'Set the variable below in .env, Settings > Secrets, or Windows Environment Variables.',
      'Select Grok and pair with Device Speech (or Gemini/Groq audio).',
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyUrlLabel: 'platform.openai.com/api-keys',
    envSnippet: 'OPENAI_API_KEY="YOUR_KEY"',
    defaultModel: 'gpt-4o-mini',
    steps: [
      'Create a key in the OpenAI dashboard.',
      'Set the variable below in .env, Settings > Secrets, or Windows Environment Variables.',
      'Select OpenAI in Settings (Whisper audio + GPT text).',
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    keyUrl: 'https://console.groq.com/keys',
    keyUrlLabel: 'console.groq.com/keys',
    envSnippet: 'GROQ_API_KEY="YOUR_KEY"',
    defaultModel: 'llama-3.3-70b-versatile',
    steps: [
      'Create a key in the Groq Console.',
      'Set the variable below in .env, Settings > Secrets, or Windows Environment Variables.',
      'Select Groq in Settings (fast Whisper audio + Llama text).',
    ],
  },
  {
    id: 'custom',
    label: 'Custom / Local',
    keyUrl: 'https://ollama.com',
    keyUrlLabel: 'ollama.com',
    envSnippet:
      'CUSTOM_AI_BASE_URL="http://localhost:11434/v1"\nCUSTOM_AI_API_KEY=""\nCUSTOM_AI_MODEL="llama3.2"',
    defaultModel: 'llama3.2',
    steps: [
      'Run Ollama, LM Studio, OpenRouter, or any OpenAI-compatible server.',
      'Set the variables below in .env or Windows Environment Variables.',
      'Select Custom / Local and use Device Speech if no audio model.',
    ],
  },
];

const SHORTCUT_ROWS: Array<{ keys: string[]; action: string; scope: string }> = [
  {
    keys: ['Ctrl', 'Shift', 'Space'],
    action: 'Start or finish dictation and auto-paste at cursor',
    scope: 'Windows .exe',
  },
  {
    keys: ['Space'],
    action: 'Start or finish dictation (outside text boxes)',
    scope: 'Web & App',
  },
  {
    keys: ['Esc'],
    action: 'Cancel current recording without organizing',
    scope: 'Web & App',
  },
  {
    keys: ['Click', 'Finish'],
    action: 'Stop recording and organize text',
    scope: 'Web & App',
  },
  {
    keys: ['Ctrl', 'V'],
    action: 'Paste manually if Auto-copy is enabled',
    scope: 'Web',
  },
];

function KeyCap({ label }: { label: string }) {
  return (
    <kbd className="font-mono text-[11px] font-medium px-2 py-0.5 rounded-md border border-[var(--kow-border)] bg-[var(--kow-surface-muted)] text-[var(--kow-text)] whitespace-nowrap">
      {label}
    </kbd>
  );
}

export function SetupGuideModal({
  initialTab = 'ai',
  initialProvider = 'gemini',
  onClose,
}: SetupGuideModalProps) {
  const [tab, setTab] = useState<GuideTab>(initialTab);
  const [selected, setSelected] = useState<ProviderId>(initialProvider);
  const [copied, setCopied] = useState(false);

  const guide = GUIDES.find((g) => g.id === selected) ?? GUIDES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(guide.envSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure.
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-5 sm:p-6 space-y-5 shadow-lg max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="guide-modal-title" className="text-base font-semibold text-[var(--kow-text)]">
            Guide
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--kow-secondary)] hover:bg-[var(--kow-surface-muted)] hover:text-[var(--kow-text)] transition-colors"
            aria-label="Close guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Guide Tabs: AI Setup | Shortcuts */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--kow-surface-muted)]">
          <button
            type="button"
            onClick={() => setTab('ai')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'ai'
                ? 'bg-[var(--kow-surface)] text-[var(--kow-text)] shadow-xs'
                : 'text-[var(--kow-secondary)] hover:text-[var(--kow-text)]'
            }`}
          >
            AI Setup
          </button>
          <button
            type="button"
            onClick={() => setTab('shortcuts')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'shortcuts'
                ? 'bg-[var(--kow-surface)] text-[var(--kow-text)] shadow-xs'
                : 'text-[var(--kow-secondary)] hover:text-[var(--kow-text)]'
            }`}
          >
            Shortcuts
          </button>
        </div>

        {tab === 'ai' ? (
          <div className="space-y-4">
            {/* Provider selector tabs */}
            <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[var(--kow-surface-muted)]">
              {GUIDES.map((item) => {
                const active = item.id === selected;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelected(item.id);
                      setCopied(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[var(--kow-surface)] text-[var(--kow-text)] shadow-xs'
                        : 'text-[var(--kow-secondary)] hover:text-[var(--kow-text)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* 3 crisp steps */}
            <ol className="space-y-2.5 text-sm text-[var(--kow-text)]">
              {guide.steps.map((step, index) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-medium text-[var(--kow-primary)] mt-0.5 tabular-nums w-4 shrink-0">
                    {index + 1}.
                  </span>
                  <span className="leading-snug">{step}</span>
                </li>
              ))}
            </ol>

            {/* Copyable env snippet */}
            <div className="rounded-xl border border-[var(--kow-border)] bg-[var(--kow-surface-muted)] p-3 flex items-start justify-between gap-3">
              <pre className="font-mono text-xs text-[var(--kow-text)] whitespace-pre-wrap break-all m-0 leading-relaxed">
                {guide.envSnippet}
              </pre>
              <button
                type="button"
                onClick={handleCopy}
                className="h-7 px-2.5 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-medium text-[var(--kow-text)] hover:bg-[var(--kow-background)] inline-flex items-center gap-1 shrink-0 transition-colors"
              >
                {copied ? <Check className="w-3 h-3 text-[var(--kow-primary)]" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
              <a
                href={guide.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--kow-primary)] hover:underline"
              >
                <span>{guide.keyUrlLabel}</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <span className="font-mono text-[11px] text-[var(--kow-secondary)]">
                Default: {guide.defaultModel}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Simple 3-step global hotkey workflow */}
            <div className="rounded-xl border border-[var(--kow-border)] bg-[var(--kow-primary-soft)] p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[var(--kow-primary)]">
                How Global Dictation Works (.exe)
              </p>
              <ol className="space-y-1.5 text-sm text-[var(--kow-text)]">
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs text-[var(--kow-primary)] mt-0.5 tabular-nums w-4 shrink-0">1.</span>
                  <span>Click inside any app (Word, Chrome, WhatsApp, VS Code).</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs text-[var(--kow-primary)] mt-0.5 tabular-nums w-4 shrink-0">2.</span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    Press <KeyCap label="Ctrl" /> <KeyCap label="Shift" /> <KeyCap label="Space" /> and speak.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs text-[var(--kow-primary)] mt-0.5 tabular-nums w-4 shrink-0">3.</span>
                  <span>Press again to paste clean text right at your cursor.</span>
                </li>
              </ol>
            </div>

            {/* Keycap reference list */}
            <div className="divide-y divide-[var(--kow-border)] rounded-xl border border-[var(--kow-border)] overflow-hidden">
              {SHORTCUT_ROWS.map((row) => (
                <div
                  key={row.action}
                  className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--kow-surface)]"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-medium text-[var(--kow-text)]">
                      {row.action}
                    </p>
                    <p className="text-[11px] text-[var(--kow-secondary)]">
                      {row.scope}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {row.keys.map((key, idx) => (
                      <span key={key} className="inline-flex items-center gap-1">
                        {idx > 0 && (
                          <span className="text-[10px] text-[var(--kow-secondary)]">+</span>
                        )}
                        <KeyCap label={key} />
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-[var(--kow-secondary)]">
              Tip: Right-click the KOW tray icon near the Windows clock to open or quit. Works on Bengali keyboard layouts too.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
