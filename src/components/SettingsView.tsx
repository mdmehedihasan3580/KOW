import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  Download,
  Keyboard,
  Mic,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_MODELS,
  SPEECH_LOCALE_OPTIONS,
  type CustomAiProfile,
  type DictationSettings,
  type ProviderId,
  type ProviderInfo,
  type SpeechEngine,
} from '../types';
import { SetupGuideModal, type GuideTab } from './SetupGuideModal';

interface SettingsViewProps {
  providers: ProviderInfo[];
  settings: DictationSettings;
  deviceSpeechSupported: boolean;
  onSelectProvider: (providerId: ProviderId) => void;
  onChangeModel: (providerId: ProviderId, model: string) => void;
  onAddProfile: (profile: Omit<CustomAiProfile, 'id'>) => void;
  onSelectProfile: (profileId: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onChangeSpeechEngine: (engine: SpeechEngine) => void;
  onChangeSpeechLocale: (locale: 'bn-BD' | 'en-US' | 'en-GB') => void;
  onChangeCustomInstruction: (instruction: string) => void;
  onToggleKeepRaw: () => void;
  onToggleSoundCues: () => void;
  onAddWord: (word: string) => void;
  onRemoveWord: (word: string) => void;
  onExportConfig: () => void;
  onImportConfig: (file: File) => void;
  configNotice: string | null;
}

const PROVIDER_SHORT_HINT: Record<ProviderId, string> = {
  gemini: 'Audio + Text · Fastest',
  grok: 'Text AI · Pair w/ Speech',
  openai: 'Whisper + GPT',
  groq: 'Fast Whisper + Llama',
  custom: 'Ollama / OpenRouter / Any',
};

export function SettingsView({
  providers,
  settings,
  deviceSpeechSupported,
  onSelectProvider,
  onChangeModel,
  onAddProfile,
  onSelectProfile,
  onDeleteProfile,
  onChangeSpeechEngine,
  onChangeSpeechLocale,
  onChangeCustomInstruction,
  onToggleKeepRaw,
  onToggleSoundCues,
  onAddWord,
  onRemoveWord,
  onExportConfig,
  onImportConfig,
  configNotice,
}: SettingsViewProps) {
  const [newWord, setNewWord] = useState('');
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [profileLabel, setProfileLabel] = useState('');
  const [profileProvider, setProfileProvider] = useState<ProviderId>('gemini');
  const [profileModel, setProfileModel] = useState(DEFAULT_MODELS.gemini);
  const [profileEndpoint, setProfileEndpoint] = useState('');
  const [guideState, setGuideState] = useState<{ tab: GuideTab; provider: ProviderId } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const activeProfile =
    settings.profiles.find((p) => p.id === settings.activeProfileId) ?? null;
  const resolvedProviderId = activeProfile?.providerId ?? settings.providerId;
  const activeProviderMeta = providers.find((p) => p.id === resolvedProviderId);
  const activeModel =
    activeProfile?.model ||
    settings.models[resolvedProviderId] ||
    activeProviderMeta?.defaultModel ||
    '';

  const handleAddWord = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newWord.trim();
    if (!cleaned) return;
    onAddWord(cleaned);
    setNewWord('');
  };

  const handleProviderChangeInForm = (next: ProviderId) => {
    setProfileProvider(next);
    setProfileModel(DEFAULT_MODELS[next] || '');
  };

  const handleCreateProfile = (e: FormEvent) => {
    e.preventDefault();
    const label = profileLabel.trim();
    if (!label) return;
    onAddProfile({
      label,
      providerId: profileProvider,
      model: profileModel.trim() || DEFAULT_MODELS[profileProvider],
      localEndpointHint:
        profileProvider === 'custom' ? profileEndpoint.trim() || undefined : undefined,
    });
    setProfileLabel('');
    setProfileEndpoint('');
    setShowProfileForm(false);
  };

  const handleImportFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onImportConfig(file);
    event.target.value = '';
  };

  return (
    <div className="space-y-7">
      {/* Header + Quick Guides + Export/Import */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--kow-text)]">
          Settings
        </h1>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setGuideState({ tab: 'ai', provider: resolvedProviderId })}
            className="h-9 px-3.5 rounded-full bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>AI Guide</span>
          </button>
          <button
            type="button"
            onClick={() => setGuideState({ tab: 'shortcuts', provider: resolvedProviderId })}
            className="h-9 px-3.5 rounded-full border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-semibold text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Keyboard className="w-3.5 h-3.5 text-[var(--kow-primary)]" />
            <span>Shortcuts</span>
          </button>
          <button
            type="button"
            onClick={onExportConfig}
            className="h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-medium text-[var(--kow-secondary)] hover:text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            title="Export settings JSON"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-medium text-[var(--kow-secondary)] hover:text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            title="Import settings JSON"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Import</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {configNotice && (
        <div className="rounded-xl border border-[var(--kow-primary)]/30 bg-[var(--kow-primary-soft)] px-4 py-2.5 text-xs font-medium text-[var(--kow-primary)]">
          {configNotice}
        </div>
      )}

      {/* Active Setup Summary Strip */}
      <section className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-0.5 min-w-0">
          <p className="text-[11px] font-medium text-[var(--kow-secondary)]">Active AI</p>
          <p className="text-sm font-semibold text-[var(--kow-text)] truncate">
            {activeProfile?.label || activeProviderMeta?.name || resolvedProviderId}
          </p>
        </div>
        <div className="space-y-0.5 min-w-0">
          <p className="text-[11px] font-medium text-[var(--kow-secondary)]">Model</p>
          <p className="text-xs font-mono text-[var(--kow-text)] truncate pt-0.5">
            {activeModel || 'Default'}
          </p>
        </div>
        <div className="space-y-0.5 min-w-0">
          <p className="text-[11px] font-medium text-[var(--kow-secondary)]">Voice Input</p>
          <p className="text-sm font-semibold text-[var(--kow-text)] truncate">
            {settings.speechEngine === 'device_speech'
              ? `Device Speech (${settings.speechLocale})`
              : 'AI Audio'}
          </p>
        </div>
      </section>

      {/* Step 1: Choose & Configure Your AI Provider (Visual Tiles) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--kow-text)]">
            1. Choose Your AI
          </h2>
          <button
            type="button"
            onClick={() => setShowProfileForm((v) => !v)}
            className="text-xs font-medium text-[var(--kow-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showProfileForm ? 'Hide Profile Form' : 'Save Custom Profile'}</span>
          </button>
        </div>

        {/* Friendly Provider Selection Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {providers.map((provider) => {
            const isActive = !settings.activeProfileId && settings.providerId === provider.id;
            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => onSelectProvider(provider.id)}
                className={`p-3.5 rounded-2xl border text-left transition-colors flex flex-col justify-between gap-2 min-h-[86px] ${
                  isActive
                    ? 'border-[var(--kow-primary)] bg-[var(--kow-primary-soft)]'
                    : 'border-[var(--kow-border)] bg-[var(--kow-surface)] hover:bg-[var(--kow-surface-muted)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-sm font-semibold text-[var(--kow-text)] truncate">
                    {provider.name.replace(' (xAI)', '').replace(' / Local AI', '')}
                  </span>
                  {isActive && <Check className="w-4 h-4 text-[var(--kow-primary)] shrink-0" />}
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] text-[var(--kow-secondary)] leading-tight">
                    {PROVIDER_SHORT_HINT[provider.id]}
                  </p>
                  <p
                    className={`text-[11px] font-medium ${
                      provider.configured
                        ? 'text-[var(--kow-primary)]'
                        : 'text-[var(--kow-secondary)]/80'
                    }`}
                  >
                    {provider.configured ? 'Ready' : 'Key not set'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Inline configuration panel for the selected provider */}
        {activeProviderMeta && !activeProfile && (
          <div className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span className="text-xs font-medium text-[var(--kow-secondary)]">Model:</span>
              {activeProviderMeta.id === 'custom' ? (
                <input
                  type="text"
                  value={settings.models.custom}
                  onChange={(e) => onChangeModel('custom', e.target.value)}
                  placeholder="e.g. llama3.2 or deepseek-chat"
                  className="h-9 w-56 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-mono text-[var(--kow-text)] focus:outline-none focus:border-[var(--kow-primary)]"
                />
              ) : (
                <input
                  list={`models-${activeProviderMeta.id}`}
                  value={settings.models[activeProviderMeta.id] ?? activeProviderMeta.defaultModel}
                  onChange={(e) => onChangeModel(activeProviderMeta.id, e.target.value)}
                  placeholder="Type or choose model"
                  className="h-9 w-56 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-mono text-[var(--kow-text)] focus:outline-none focus:border-[var(--kow-primary)]"
                />
              )}
              {activeProviderMeta.id !== 'custom' && (
                <datalist id={`models-${activeProviderMeta.id}`}>
                  {activeProviderMeta.models.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              )}
              <span className="text-[11px] font-mono text-[var(--kow-secondary)]">
                Env: {activeProviderMeta.envVar}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setGuideState({ tab: 'ai', provider: activeProviderMeta.id })}
              className="text-xs font-semibold text-[var(--kow-primary)] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Setup {activeProviderMeta.name.replace(' (xAI)', '')} →
            </button>
          </div>
        )}

        {/* Optional: Save / Switch Custom AI Profiles */}
        {(showProfileForm || settings.profiles.length > 0) && (
          <div className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-4 space-y-3">
            {showProfileForm && (
              <form onSubmit={handleCreateProfile} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={profileLabel}
                  onChange={(e) => setProfileLabel(e.target.value)}
                  placeholder="Profile name (e.g. My Grok)"
                  maxLength={50}
                  className="sm:col-span-3 h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 focus:outline-none focus:border-[var(--kow-primary)]"
                />
                <select
                  value={profileProvider}
                  onChange={(e) => handleProviderChangeInForm(e.target.value as ProviderId)}
                  aria-label="Profile provider"
                  className="sm:col-span-3 h-9 px-2.5 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs text-[var(--kow-text)] focus:outline-none focus:border-[var(--kow-primary)]"
                >
                  <option value="gemini">Gemini</option>
                  <option value="grok">Grok</option>
                  <option value="openai">OpenAI</option>
                  <option value="groq">Groq</option>
                  <option value="custom">Custom / Local</option>
                </select>
                <input
                  type="text"
                  value={profileModel}
                  onChange={(e) => setProfileModel(e.target.value)}
                  placeholder="Any model ID"
                  maxLength={80}
                  className="sm:col-span-4 h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-mono text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 focus:outline-none focus:border-[var(--kow-primary)]"
                />
                <button
                  type="submit"
                  disabled={!profileLabel.trim()}
                  className="sm:col-span-2 h-9 px-3 rounded-full text-xs font-semibold bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
                {profileProvider === 'custom' && (
                  <input
                    type="url"
                    value={profileEndpoint}
                    onChange={(e) => setProfileEndpoint(e.target.value)}
                    placeholder="Desktop endpoint (e.g. http://localhost:11434/v1)"
                    maxLength={160}
                    className="sm:col-span-12 h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-mono text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 focus:outline-none focus:border-[var(--kow-primary)]"
                  />
                )}
              </form>
            )}

            {settings.profiles.length > 0 && (
              <div className={`divide-y divide-[var(--kow-border)] ${showProfileForm ? 'border-t border-[var(--kow-border)] pt-2' : ''}`}>
                {settings.profiles.map((profile) => {
                  const isActive = settings.activeProfileId === profile.id;
                  const meta = providers.find((p) => p.id === profile.providerId);
                  return (
                    <div
                      key={profile.id}
                      className="py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 text-xs min-w-0">
                        <span className="font-semibold text-[var(--kow-text)]">{profile.label}</span>
                        <span className="text-[var(--kow-secondary)]" aria-hidden="true">·</span>
                        <span className="text-[var(--kow-secondary)]">
                          {meta?.name ?? profile.providerId}
                        </span>
                        {profile.model && (
                          <>
                            <span className="text-[var(--kow-secondary)]" aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-[var(--kow-secondary)]">
                              {profile.model}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onSelectProfile(profile.id)}
                          className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-[var(--kow-primary)] text-[var(--kow-on-primary)]'
                              : 'border border-[var(--kow-border)] text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)]'
                          }`}
                        >
                          {isActive && <Check className="w-3 h-3" />}
                          <span>{isActive ? 'Active' : 'Use'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProfile(profile.id)}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--kow-secondary)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                          aria-label={`Delete ${profile.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Step 2: Voice Input Source */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--kow-text)]">
          2. Voice Input
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onChangeSpeechEngine('ai_audio')}
            className={`p-4 rounded-2xl border text-left transition-colors flex items-start justify-between gap-3 ${
              settings.speechEngine === 'ai_audio'
                ? 'border-[var(--kow-primary)] bg-[var(--kow-primary-soft)]'
                : 'border-[var(--kow-border)] bg-[var(--kow-surface)] hover:bg-[var(--kow-surface-muted)]/60'
            }`}
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--kow-text)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--kow-primary)]" />
                <span>AI Audio</span>
              </div>
              <p className="text-xs text-[var(--kow-secondary)]">
                Best for Bengali, English &amp; Banglish
              </p>
            </div>
            {settings.speechEngine === 'ai_audio' && (
              <Check className="w-4 h-4 text-[var(--kow-primary)] shrink-0 mt-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeSpeechEngine('device_speech')}
            className={`p-4 rounded-2xl border text-left transition-colors flex items-start justify-between gap-3 ${
              settings.speechEngine === 'device_speech'
                ? 'border-[var(--kow-primary)] bg-[var(--kow-primary-soft)]'
                : 'border-[var(--kow-border)] bg-[var(--kow-surface)] hover:bg-[var(--kow-surface-muted)]/60'
            }`}
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--kow-text)]">
                <Mic className="w-3.5 h-3.5 text-[var(--kow-primary)]" />
                <span>Device Speech</span>
              </div>
              <p className="text-xs text-[var(--kow-secondary)]">
                Free · No audio key needed
              </p>
            </div>
            {settings.speechEngine === 'device_speech' && (
              <Check className="w-4 h-4 text-[var(--kow-primary)] shrink-0 mt-0.5" />
            )}
          </button>
        </div>

        {settings.speechEngine === 'device_speech' && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--kow-secondary)]">Mic language</span>
              <select
                value={settings.speechLocale}
                onChange={(e) => onChangeSpeechLocale(e.target.value as 'bn-BD' | 'en-US' | 'en-GB')}
                aria-label="Mic language"
                className="h-8 px-2.5 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs text-[var(--kow-text)] focus:outline-none focus:border-[var(--kow-primary)]"
              >
                {SPEECH_LOCALE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            {!deviceSpeechSupported && (
              <span className="text-xs text-amber-700 dark:text-amber-400">
                Not supported in this browser.
              </span>
            )}
          </div>
        )}
      </section>

      {/* Step 3: Personalize */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--kow-text)]">
          3. Personalize
        </h2>

        <div className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] divide-y divide-[var(--kow-border)]">
          {/* Custom Instruction */}
          <div className="p-4 space-y-2">
            <label htmlFor="custom-instruction" className="block text-xs font-medium text-[var(--kow-text)]">
              Custom Instruction
            </label>
            <textarea
              id="custom-instruction"
              value={settings.customInstruction}
              onChange={(e) => onChangeCustomInstruction(e.target.value)}
              maxLength={600}
              rows={2}
              placeholder="Optional rule for your AI..."
              className="w-full p-3 rounded-xl border border-[var(--kow-border)] bg-[var(--kow-surface)] text-sm text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 resize-y focus:outline-none focus:border-[var(--kow-primary)]"
            />
          </div>

          {/* Dictionary */}
          <div className="p-4 space-y-3">
            <span className="block text-xs font-medium text-[var(--kow-text)]">
              Dictionary
            </span>
            <form onSubmit={handleAddWord} className="flex items-center gap-2">
              <input
                type="text"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="Add word..."
                maxLength={60}
                className="h-9 flex-1 max-w-sm px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-sm text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 focus:outline-none focus:border-[var(--kow-primary)]"
              />
              <button
                type="submit"
                disabled={!newWord.trim()}
                className="h-9 px-4 rounded-full text-xs font-semibold bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            {settings.dictionary.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {settings.dictionary.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface-muted)] text-xs text-[var(--kow-text)]"
                  >
                    <span>{word}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveWord(word)}
                      className="text-[var(--kow-secondary)] hover:text-red-600 dark:hover:text-red-400"
                      aria-label={`Remove ${word}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Raw Transcript toggle */}
          <label className="px-4 py-3.5 flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-xs font-medium text-[var(--kow-text)]">
              Show Raw Transcript
            </span>
            <input
              type="checkbox"
              checked={settings.keepRawTranscript}
              onChange={onToggleKeepRaw}
              className="w-4 h-4 accent-[var(--kow-primary)] shrink-0"
            />
          </label>

          {/* Subtle Web Audio cues toggle */}
          <label className="px-4 py-3.5 flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-xs font-medium text-[var(--kow-text)]">
              Start &amp; stop sound cues
            </span>
            <input
              type="checkbox"
              checked={settings.soundCues}
              onChange={onToggleSoundCues}
              className="w-4 h-4 accent-[var(--kow-primary)] shrink-0"
            />
          </label>
        </div>
      </section>

      {guideState !== null && (
        <SetupGuideModal
          initialTab={guideState.tab}
          initialProvider={guideState.provider}
          onClose={() => setGuideState(null)}
        />
      )}
    </div>
  );
}
