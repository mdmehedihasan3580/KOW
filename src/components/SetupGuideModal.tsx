import { useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import type { ProviderId } from '../types';

interface SetupGuideModalProps {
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
    defaultModel: 'gemini-helium',
    steps: [
      'Create an API key from Google AI Studio.',
      'Add the line below to your .env or Settings > Secrets.',
      'Select Gemini in Settings (supports audio + text).',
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
      'Create an API key in the xAI Console.',
      'Add the line below to your .env or Settings > Secrets.',
      'Select Grok and pair with Device Speech (or Gemini audio).',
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
      'Create an API key in the OpenAI dashboard.',
      'Add the line below to your .env or Settings > Secrets.',
      'Select OpenAI in Settings (supports audio + text).',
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
      'Create an API key in the Groq Console.',
      'Add the line below to your .env or Settings > Secrets.',
      'Select Groq in Settings (fast Whisper audio + text).',
    ],
  },
  {
    id: 'custom',
    label: 'Custom / Local',
    keyUrl: 'https://ollama.com',
    keyUrlLabel: 'ollama.com',
    envSnippet: 'CUSTOM_AI_BASE_URL="http://localhost:11434/v1"\nCUSTOM_AI_API_KEY=""\nCUSTOM_AI_MODEL="llama3.2"',
    defaultModel: 'llama3.2',
    steps: [
      'Start Ollama, LM Studio, or any OpenAI-compatible API.',
      'Add the variables below to your .env file.',
      'Select Custom / Local and use Device Speech if no audio model.',
    ],
  },
];

export function SetupGuideModal({ initialProvider = 'gemini', onClose }: SetupGuideModalProps) {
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
        className="w-full max-w-lg rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-5 sm:p-6 space-y-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="guide-modal-title" className="text-base font-semibold text-[var(--kow-text)]">
            AI Setup Guide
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
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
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
              <span className="font-mono text-xs text-[var(--kow-primary)] mt-0.5 tabular-nums w-4 shrink-0">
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

        {/* Footer links */}
        <div className="pt-1 flex items-center justify-between gap-3 text-xs">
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
            Model: {guide.defaultModel}
          </span>
        </div>
      </div>
    </div>
  );
}
