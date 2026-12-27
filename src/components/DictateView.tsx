import { useRef, useState, type ChangeEvent, type DragEvent, type RefObject } from 'react';
import {
  AlignLeft,
  Check,
  Copy,
  FileText,
  Globe,
  List,
  Loader2,
  Mail,
  MessageSquare,
  Mic,
  RefreshCw,
  Square,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  STYLE_OPTIONS,
  type DictationSettings,
  type DictationStyle,
  type OutputLanguage,
  type ProviderInfo,
} from '../types';
import { countWords, formatDuration } from '../lib/storage';
import { KowLogo } from './KowLogo';
import { VoiceWave } from './VoiceWave';

const STYLE_ICONS: Record<DictationStyle, typeof AlignLeft> = {
  clean: AlignLeft,
  structured: FileText,
  email: Mail,
  chat: MessageSquare,
  bullets: List,
  ai_command: Terminal,
};

interface DictateViewProps {
  settings: DictationSettings;
  activeProvider: ProviderInfo | undefined;
  activeProfileLabel: string | null;
  activeModel: string;
  isRecording: boolean;
  isProcessing: boolean;
  processingLabel: string;
  durationSec: number;
  audioLevelRef: RefObject<number>;
  rawText: string;
  organizedText: string;
  companionText: string;
  companionLanguage: OutputLanguage | null;
  detectedStyle?: DictationStyle | null;
  detectedLanguage?: OutputLanguage | null;
  errorMessage: string | null;
  copiedState: boolean;
  copiedCompanionState: boolean;
  copiedBothState: boolean;
  copiedRawState: boolean;
  hasRetryAudio: boolean;
  onToggleRecording: () => void;
  onCancelRecording: () => void;
  onRetryAudio: () => void;
  onUploadAudio: (file: File) => void;
  onUpdateStyle: (style: DictationStyle) => void;
  onUpdateLanguage: (language: OutputLanguage) => void;
  onToggleAutoCopy: () => void;
  onChangeRawText: (value: string) => void;
  onChangeOrganizedText: (value: string) => void;
  onChangeCompanionText: (value: string) => void;
  onOrganizeRawText: () => void;
  onCopyOrganized: () => void;
  onCopyCompanion: () => void;
  onCopyBoth: () => void;
  onCopyRaw: () => void;
  onClearAll: () => void;
  onOpenSettings: () => void;
}

export function DictateView({
  settings,
  activeProvider,
  activeProfileLabel,
  activeModel,
  isRecording,
  isProcessing,
  processingLabel,
  durationSec,
  audioLevelRef,
  rawText,
  organizedText,
  companionText,
  companionLanguage,
  detectedStyle,
  detectedLanguage,
  errorMessage,
  copiedState,
  copiedCompanionState,
  copiedBothState,
  copiedRawState,
  hasRetryAudio,
  onToggleRecording,
  onCancelRecording,
  onRetryAudio,
  onUploadAudio,
  onUpdateStyle,
  onUpdateLanguage,
  onToggleAutoCopy,
  onChangeRawText,
  onChangeOrganizedText,
  onChangeCompanionText,
  onOrganizeRawText,
  onCopyOrganized,
  onCopyCompanion,
  onCopyBoth,
  onCopyRaw,
  onClearAll,
  onOpenSettings,
}: DictateViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingAudio, setIsDraggingAudio] = useState(false);
  const currentStyleMeta = STYLE_OPTIONS.find((s) => s.id === settings.style);
  const activeLangMeta = LANGUAGE_OPTIONS.find((l) => l.id === settings.language);
  const wordCount = countWords(organizedText);
  const providerName = activeProfileLabel || activeProvider?.name || 'Gemini';
  const speechEngineLabel = settings.speechEngine === 'device_speech' ? 'Device Speech' : 'AI Audio';

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadAudio(file);
    }
    event.target.value = '';
  };

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    if (isRecording || isProcessing) return;
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
      if (!isDraggingAudio) setIsDraggingAudio(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDraggingAudio(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDraggingAudio(false);
    if (isRecording || isProcessing) return;
    const file = event.dataTransfer.files?.[0];
    if (file && file.type.startsWith('audio/')) {
      onUploadAudio(file);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quiet contextual line — unboxed metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--kow-secondary)]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-[var(--kow-text)]">{providerName}</span>
          {activeModel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px]">{activeModel}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{speechEngineLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{currentStyleMeta?.label}</span>
          <span aria-hidden="true">·</span>
          <span>{activeLangMeta?.label}</span>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="text-xs font-medium text-[var(--kow-primary)] hover:underline whitespace-nowrap shrink-0"
        >
          AI & Guide
        </button>
      </div>

      {/* Primary Voice Capture Surface — switches seamlessly into the KOW Listening Card */}
      <section
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-3xl border bg-[var(--kow-surface)] p-6 sm:p-8 transition-colors ${
          isDraggingAudio
            ? 'border-[var(--kow-primary)] border-dashed bg-[var(--kow-primary-soft)]/50'
            : 'border-[var(--kow-border)]'
        }`}
      >
        {isRecording ? (
          <div className="space-y-7">
            {/* Top row matching KOW Clean Preview: Logo left, live Listening indicator right */}
            <div className="flex items-center justify-between gap-4">
              <KowLogo height={20} />
              <div className="inline-flex items-center gap-2 text-sm font-medium text-[var(--kow-text)]">
                <span
                  className="w-2 h-2 rounded-full bg-[var(--kow-primary)]"
                  aria-hidden="true"
                />
                <span>Listening</span>
              </div>
            </div>

            {/* Smooth tapered voice wave that flattens to a straight line at both edges */}
            <VoiceWave
              levelRef={audioLevelRef}
              gentleFallback={settings.speechEngine === 'device_speech'}
            />

            {/* Bottom divider row matching KOW Clean Preview: Timer left, Cancel + Finish pill right */}
            <div className="pt-5 border-t border-[var(--kow-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-base font-medium text-[var(--kow-secondary)] tabular-nums">
                  {formatDuration(durationSec)}
                </span>
                {settings.speechEngine === 'device_speech' && (
                  <span className="text-xs text-[var(--kow-secondary)]">
                    {settings.speechLocale}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onCancelRecording}
                  className="h-10 px-4 rounded-full border border-[var(--kow-border)] text-xs font-medium text-[var(--kow-secondary)] hover:text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onToggleRecording}
                  className="h-10 px-6 rounded-full inline-flex items-center gap-2 text-sm font-semibold bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kow-primary)]"
                >
                  <Square className="w-3 h-3 fill-current rounded-[2px]" />
                  <span>Finish</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center gap-5">
            <div className="space-y-1.5 max-w-xl">
              <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--kow-text)] [text-wrap:balance]">
                Speak naturally, get organized text
              </h1>
              <p className="text-xs text-[var(--kow-secondary)]">
                Press{' '}
                <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded border border-[var(--kow-border)] bg-[var(--kow-surface-muted)] text-[var(--kow-text)]">
                  Space
                </kbd>{' '}
                to start or finish
              </p>
            </div>

            <div className="flex flex-col items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onToggleRecording}
                disabled={isProcessing}
                className="h-12 px-7 rounded-full inline-flex items-center gap-2.5 text-sm font-semibold bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kow-primary)] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="whitespace-nowrap">{processingLabel || 'Organizing...'}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span className="whitespace-nowrap">Start Dictating</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Compact Mode Selector + Language Utility Bar */}
        <div className="w-full mt-5 pt-4 border-t border-[var(--kow-border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--kow-secondary)]">
              Output Mode
            </span>
            <span className="hidden sm:inline text-[11px] text-[var(--kow-secondary)]">
              Voice can switch mode or language
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Output mode"
            className="flex flex-wrap items-center gap-1.5"
          >
            {STYLE_OPTIONS.map((option) => {
              const active = settings.style === option.id;
              const Icon = STYLE_ICONS[option.id];
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onUpdateStyle(option.id)}
                  title={option.hint}
                  className={`group inline-flex items-center gap-2 h-9 px-3 rounded-xl border text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kow-primary)] ${
                    active
                      ? 'border-[var(--kow-primary)] bg-[var(--kow-primary-soft)] text-[var(--kow-text)]'
                      : 'border-[var(--kow-border)] bg-[var(--kow-surface)] text-[var(--kow-secondary)] hover:text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)]/70'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                      active
                        ? 'text-[var(--kow-primary)]'
                        : 'text-[var(--kow-secondary)] group-hover:text-[var(--kow-text)]'
                    }`}
                  />
                  <span>{option.label}</span>
                  {active && (
                    <Check
                      className="w-3 h-3 text-[var(--kow-primary)] stroke-[2.75] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[var(--kow-border)] flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--kow-secondary)]">
                <Globe className="w-3.5 h-3.5" />
                <span>Language</span>
              </span>
              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--kow-surface-muted)]">
                {LANGUAGE_OPTIONS.map((lang) => {
                  const active = settings.language === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => onUpdateLanguage(lang.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[var(--kow-surface)] text-[var(--kow-text)] shadow-xs'
                          : 'text-[var(--kow-secondary)] hover:text-[var(--kow-text)]'
                      }`}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--kow-secondary)] select-none whitespace-nowrap cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoCopy}
                  onChange={onToggleAutoCopy}
                  className="w-3.5 h-3.5 rounded accent-[var(--kow-primary)]"
                />
                <span>Auto-copy</span>
              </label>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isRecording || isProcessing}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--kow-border)] text-xs font-medium text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Audio</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Error banner */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-800 dark:text-red-300 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{errorMessage}</span>
          <div className="flex items-center gap-3 shrink-0">
            {hasRetryAudio && !isProcessing && (
              <button
                type="button"
                onClick={onRetryAudio}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-700 dark:bg-red-500 text-white hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            )}
            {activeProvider && !activeProvider.configured && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-xs font-semibold underline whitespace-nowrap"
              >
                View provider settings
              </button>
            )}
          </div>
        </div>
      )}

      {/* Balanced Output Grid — automatically shows side-by-side cards when translated */}
      {(() => {
        const hasCompanion = companionText.trim().length > 0;
        const primaryLangId = detectedLanguage ?? settings.language;
        const primaryLangLabel =
          primaryLangId !== 'auto'
            ? LANGUAGE_OPTIONS.find((l) => l.id === primaryLangId)?.label ?? primaryLangId
            : null;
        const companionLangLabel =
          companionLanguage && companionLanguage !== 'auto'
            ? LANGUAGE_OPTIONS.find((l) => l.id === companionLanguage)?.label ?? companionLanguage
            : 'Original';

        return (
          <section className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Primary Organized Output Panel */}
              <div
                className={`${
                  hasCompanion
                    ? 'lg:col-span-6'
                    : settings.keepRawTranscript
                      ? 'lg:col-span-7'
                      : 'lg:col-span-12'
                } rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] flex flex-col`}
              >
                <div className="px-4 py-3 border-b border-[var(--kow-border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-sm font-semibold text-[var(--kow-text)]">
                      {hasCompanion && primaryLangLabel ? primaryLangLabel : 'Organized Output'}
                    </h2>
                    {(detectedStyle || (!hasCompanion && detectedLanguage)) && (
                      <span className="text-xs font-medium text-[var(--kow-primary)]">
                        · {[
                          detectedStyle ? (STYLE_OPTIONS.find((s) => s.id === detectedStyle)?.label ?? detectedStyle) : null,
                          !hasCompanion && detectedLanguage ? (LANGUAGE_OPTIONS.find((l) => l.id === detectedLanguage)?.label ?? detectedLanguage) : null,
                        ].filter(Boolean).join(' · ')} (voice)
                      </span>
                    )}
                    {wordCount > 0 && (
                      <span className="text-xs text-[var(--kow-secondary)] tabular-nums">
                        · {wordCount} {wordCount === 1 ? 'word' : 'words'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onOrganizeRawText}
                      disabled={isProcessing || (!rawText.trim() && !organizedText.trim())}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--kow-secondary)] hover:text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                      title="Re-organize with current style and AI provider"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Re-organize</span>
                    </button>

                    <button
                      type="button"
                      onClick={onCopyOrganized}
                      disabled={!organizedText.trim()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      {copiedState ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>
                        {copiedState
                          ? 'Copied'
                          : hasCompanion && primaryLangLabel
                            ? `Copy ${primaryLangLabel}`
                            : 'Copy'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onClearAll}
                      disabled={!organizedText && !rawText && !companionText}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--kow-secondary)] hover:bg-[var(--kow-surface-muted)] hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      aria-label="Clear text"
                      title="Clear"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  value={organizedText}
                  onChange={(e) => onChangeOrganizedText(e.target.value)}
                  placeholder={
                    settings.style === 'ai_command'
                      ? 'AI-ready command appears here.'
                      : 'Organized text appears here.'
                  }
                  className="w-full min-h-[200px] flex-1 p-4 bg-transparent text-[15px] leading-relaxed text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 resize-y focus:outline-none"
                />
              </div>

              {/* Companion Organized Panel (e.g. বাংলা alongside English when translated) */}
              {hasCompanion && (
                <div className="lg:col-span-6 rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] flex flex-col">
                  <div className="px-4 py-3 border-b border-[var(--kow-border)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-sm font-semibold text-[var(--kow-text)]">
                        {companionLangLabel}
                      </h2>
                      <span className="text-xs text-[var(--kow-secondary)] tabular-nums">
                        · {countWords(companionText)} {countWords(companionText) === 1 ? 'word' : 'words'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onCopyBoth}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--kow-secondary)] hover:text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] transition-colors whitespace-nowrap"
                        title="Copy both languages together"
                      >
                        {copiedBothState ? (
                          <Check className="w-3.5 h-3.5 text-[var(--kow-primary)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedBothState ? 'Copied' : 'Both'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={onCopyCompanion}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border border-[var(--kow-border)] bg-[var(--kow-surface-muted)] hover:bg-[var(--kow-border)]/50 text-[var(--kow-text)] transition-colors whitespace-nowrap"
                      >
                        {copiedCompanionState ? (
                          <Check className="w-3.5 h-3.5 text-[var(--kow-primary)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedCompanionState ? 'Copied' : `Copy ${companionLangLabel}`}</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    value={companionText}
                    onChange={(e) => onChangeCompanionText(e.target.value)}
                    className="w-full min-h-[200px] flex-1 p-4 bg-transparent text-[15px] leading-relaxed text-[var(--kow-text)] resize-y focus:outline-none"
                  />
                </div>
              )}

              {/* Raw Transcript Panel (side-by-side when no companion panel) */}
              {!hasCompanion && settings.keepRawTranscript && (
                <div className="lg:col-span-5 rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] flex flex-col">
                  <div className="px-4 py-3 border-b border-[var(--kow-border)] flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[var(--kow-text)]">
                      Raw Transcript
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onCopyRaw}
                        disabled={!rawText.trim()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--kow-secondary)] hover:text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                      >
                        {copiedRawState ? (
                          <Check className="w-3.5 h-3.5 text-[var(--kow-primary)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedRawState ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={onOrganizeRawText}
                        disabled={isProcessing || !rawText.trim()}
                        className="text-xs font-medium text-[var(--kow-primary)] hover:underline disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Organize
                      </button>
                    </div>
                  </div>

                  <textarea
                    value={rawText}
                    onChange={(e) => onChangeRawText(e.target.value)}
                    placeholder="Paste or dictate raw text."
                    className="w-full min-h-[200px] flex-1 p-4 bg-transparent text-sm leading-relaxed text-[var(--kow-secondary)] placeholder:text-[var(--kow-secondary)]/60 resize-y focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Compact Raw Transcript strip below bilingual pair */}
            {hasCompanion && settings.keepRawTranscript && (
              <div className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] flex flex-col">
                <div className="px-4 py-2.5 border-b border-[var(--kow-border)] flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-[var(--kow-secondary)]">
                    Raw Transcript
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onCopyRaw}
                      disabled={!rawText.trim()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-[var(--kow-secondary)] hover:text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      {copiedRawState ? (
                        <Check className="w-3.5 h-3.5 text-[var(--kow-primary)]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedRawState ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOrganizeRawText}
                      disabled={isProcessing || !rawText.trim()}
                      className="text-xs font-medium text-[var(--kow-primary)] hover:underline disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      Organize
                    </button>
                  </div>
                </div>

                <textarea
                  value={rawText}
                  onChange={(e) => onChangeRawText(e.target.value)}
                  placeholder="Paste or dictate raw text."
                  className="w-full min-h-[76px] px-4 py-3 bg-transparent text-xs leading-relaxed text-[var(--kow-secondary)] placeholder:text-[var(--kow-secondary)]/60 resize-y focus:outline-none"
                />
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
}
