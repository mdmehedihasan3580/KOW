import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { BookOpen, Check, Download, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  DEFAULT_MODELS,
  SPEECH_LOCALE_OPTIONS,
  type CustomAiProfile,
  type DictationSettings,
  type ProviderId,
  type ProviderInfo,
  type SpeechEngine,
} from '../types';
import { SetupGuideModal } from './SetupGuideModal';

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
  onAddWord: (word: string) => void;
  onRemoveWord: (word: string) => void;
  onExportConfig: () => void;
  onImportConfig: (file: File) => void;
  configNotice: string | null;
}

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
  onAddWord,
  onRemoveWord,
  onExportConfig,
  onImportConfig,
  configNotice,
}: SettingsViewProps) {
  const [newWord, setNewWord] = useState('');
  const [profileLabel, setProfileLabel] = useState('');
  const [profileProvider, setProfileProvider] = useState<ProviderId>('grok');
  const [profileModel, setProfileModel] = useState(DEFAULT_MODELS.grok);
  const [profileEndpoint, setProfileEndpoint] = useState('');
  const [guideProvider, setGuideProvider] = useState<ProviderId | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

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
      localEndpointHint: profileProvider === 'custom' ? profileEndpoint.trim() || undefined : undefined,
    });
    setProfileLabel('');
    setProfileEndpoint('');
  };

  const handleImportFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onImportConfig(file);
    event.target.value = '';
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--kow-text)]">
          Settings
        </h1>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setGuideProvider(settings.providerId)}
            className="h-9 px-3.5 rounded-full bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Guide</span>
          </button>
          <button
            type="button"
            onClick={onExportConfig}
            className="h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-medium text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-medium text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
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

      {/* AI Profiles */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-[var(--kow-text)]">
          AI Profiles
        </h2>

        <div className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-4 sm:p-5 space-y-4">
          <form onSubmit={handleCreateProfile} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={profileLabel}
              onChange={(e) => setProfileLabel(e.target.value)}
              placeholder="Name"
              maxLength={50}
              className="sm:col-span-3 h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 focus:outline-none focus:border-[var(--kow-primary)]"
            />
            <select
              value={profileProvider}
              onChange={(e) => handleProviderChangeInForm(e.target.value as ProviderId)}
              aria-label="Provider"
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
              placeholder="Model"
              maxLength={80}
              className="sm:col-span-4 h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-mono text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 focus:outline-none focus:border-[var(--kow-primary)]"
            />
            <button
              type="submit"
              disabled={!profileLabel.trim()}
              className="sm:col-span-2 h-9 px-3 rounded-full text-xs font-semibold bg-[var(--kow-primary)] hover:bg-[var(--kow-primary-hover)] text-[var(--kow-on-primary)] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>

            {profileProvider === 'custom' && (
              <input
                type="url"
                value={profileEndpoint}
                onChange={(e) => setProfileEndpoint(e.target.value)}
                placeholder="http://localhost:11434/v1"
                maxLength={160}
                className="sm:col-span-12 h-9 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-mono text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 focus:outline-none focus:border-[var(--kow-primary)]"
              />
            )}
          </form>

          {settings.profiles.length > 0 && (
            <div className="divide-y divide-[var(--kow-border)] border-t border-[var(--kow-border)] pt-2">
              {settings.profiles.map((profile) => {
                const isActive = settings.activeProfileId === profile.id;
                const providerMeta = providers.find((p) => p.id === profile.providerId);
                return (
                  <div
                    key={profile.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 text-xs min-w-0">
                      <span className="font-semibold text-[var(--kow-text)]">
                        {profile.label}
                      </span>
                      <span className="text-[var(--kow-secondary)]" aria-hidden="true">·</span>
                      <span className="text-[var(--kow-secondary)]">
                        {providerMeta?.name ?? profile.providerId}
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
                        className={`h-8 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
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
      </section>

      {/* Voice Input Engine */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-[var(--kow-text)]">
          Voice Input
        </h2>

        <div className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--kow-surface-muted)]">
            <button
              type="button"
              onClick={() => onChangeSpeechEngine('ai_audio')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                settings.speechEngine === 'ai_audio'
                  ? 'bg-[var(--kow-surface)] text-[var(--kow-text)] shadow-xs'
                  : 'text-[var(--kow-secondary)] hover:text-[var(--kow-text)]'
              }`}
            >
              AI Audio
            </button>
            <button
              type="button"
              onClick={() => onChangeSpeechEngine('device_speech')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                settings.speechEngine === 'device_speech'
                  ? 'bg-[var(--kow-surface)] text-[var(--kow-text)] shadow-xs'
                  : 'text-[var(--kow-secondary)] hover:text-[var(--kow-text)]'
              }`}
            >
              Device Speech
            </button>
          </div>

          {settings.speechEngine === 'device_speech' && (
            <select
              value={settings.speechLocale}
              onChange={(e) => onChangeSpeechLocale(e.target.value as 'bn-BD' | 'en-US' | 'en-GB')}
              aria-label="Mic language"
              className="h-9 px-2.5 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs text-[var(--kow-text)] focus:outline-none focus:border-[var(--kow-primary)]"
            >
              {SPEECH_LOCALE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>

        {settings.speechEngine === 'device_speech' && !deviceSpeechSupported && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            Not supported in this browser.
          </p>
        )}
      </section>

      {/* Connected AI Providers */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--kow-text)]">
            Providers
          </h2>
          <button
            type="button"
            onClick={() => setGuideProvider(settings.providerId)}
            className="text-xs font-medium text-[var(--kow-primary)] hover:underline whitespace-nowrap"
          >
            How to connect
          </button>
        </div>

        <div className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] divide-y divide-[var(--kow-border)] overflow-hidden">
          {providers.map((provider) => {
            const isActive = !settings.activeProfileId && settings.providerId === provider.id;
            const currentModel = settings.models[provider.id] ?? provider.defaultModel;
            return (
              <div
                key={provider.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  isActive ? 'bg-[var(--kow-primary-soft)]' : ''
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                  <span className="text-sm font-semibold text-[var(--kow-text)]">
                    {provider.name}
                  </span>
                  <span className="text-xs text-[var(--kow-secondary)]" aria-hidden="true">·</span>
                  <span
                    className={`text-xs font-medium ${
                      provider.configured
                        ? 'text-[var(--kow-primary)]'
                        : 'text-[var(--kow-secondary)]'
                    }`}
                  >
                    {provider.configured ? 'Ready' : 'Not set'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGuideProvider(provider.id)}
                    className="text-xs text-[var(--kow-secondary)] hover:text-[var(--kow-primary)] underline-offset-2 hover:underline ml-1"
                  >
                    Guide
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {provider.id === 'custom' ? (
                    <input
                      type="text"
                      value={currentModel}
                      onChange={(e) => onChangeModel('custom', e.target.value)}
                      placeholder="Model"
                      aria-label="Custom model"
                      className="h-9 w-40 px-3 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-mono text-[var(--kow-text)] focus:outline-none focus:border-[var(--kow-primary)]"
                    />
                  ) : (
                    <select
                      value={currentModel}
                      onChange={(e) => onChangeModel(provider.id, e.target.value)}
                      aria-label={`${provider.name} model`}
                      className="h-9 px-2.5 rounded-lg border border-[var(--kow-border)] bg-[var(--kow-surface)] text-xs font-mono text-[var(--kow-text)] focus:outline-none focus:border-[var(--kow-primary)]"
                    >
                      {provider.models.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectProvider(provider.id)}
                    className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--kow-primary)] text-[var(--kow-on-primary)]'
                        : 'border border-[var(--kow-border)] text-[var(--kow-text)] hover:bg-[var(--kow-surface-muted)]'
                    }`}
                  >
                    {isActive && <Check className="w-3.5 h-3.5" />}
                    <span>{isActive ? 'Active' : 'Use'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Custom Instruction */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-[var(--kow-text)]">
          Custom Instruction
        </h2>

        <div className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-4">
          <textarea
            value={settings.customInstruction}
            onChange={(e) => onChangeCustomInstruction(e.target.value)}
            maxLength={600}
            rows={2}
            placeholder="Optional rule for your AI..."
            className="w-full p-3 rounded-xl border border-[var(--kow-border)] bg-[var(--kow-surface)] text-sm text-[var(--kow-text)] placeholder:text-[var(--kow-secondary)]/65 resize-y focus:outline-none focus:border-[var(--kow-primary)]"
          />
        </div>
      </section>

      {/* Custom Dictionary */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-[var(--kow-text)]">
          Dictionary
        </h2>

        <div className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] p-4 space-y-3">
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
      </section>

      {/* Raw Transcript toggle */}
      <section className="rounded-2xl border border-[var(--kow-border)] bg-[var(--kow-surface)] px-4 py-3.5 flex items-center justify-between gap-4">
        <span className="text-sm font-medium text-[var(--kow-text)]">
          Show Raw Transcript
        </span>
        <input
          type="checkbox"
          checked={settings.keepRawTranscript}
          onChange={onToggleKeepRaw}
          className="w-4 h-4 accent-[var(--kow-primary)] shrink-0"
          aria-label="Show raw transcript panel"
        />
      </section>

      {guideProvider !== null && (
        <SetupGuideModal
          initialProvider={guideProvider}
          onClose={() => setGuideProvider(null)}
        />
      )}
    </div>
  );
}
