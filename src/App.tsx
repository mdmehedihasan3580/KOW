import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header, type AppTab } from './components/Header';
import { DictateView } from './components/DictateView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { useAudioRecorder } from './hooks/useAudioRecorder';
import { useBrowserSpeech } from './hooks/useBrowserSpeech';
import {
  fetchProviders,
  submitAudioDictation,
  submitTextOrganization,
} from './lib/apiClient';
import { isTauriDesktop, pasteTextAtCursor } from './lib/tauriBridge';
import {
  countWords,
  loadHistory,
  loadSettings,
  loadTheme,
  sanitizeImportedSettings,
  saveHistory,
  saveSettings,
  saveTheme,
  trimHistoryKeepingPins,
} from './lib/storage';
import { playDoneCue, playStartCue, playStopCue } from './lib/sounds';
import {
  LANGUAGE_OPTIONS,
  type CustomAiProfile,
  type DictationEntry,
  type DictationSettings,
  type DictationStyle,
  type OutputLanguage,
  type ProviderId,
  type ProviderInfo,
  type SpeechEngine,
} from './types';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected audio file.'));
    reader.readAsDataURL(file);
  });
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (!text.trim()) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dictate');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [settings, setSettings] = useState<DictationSettings>(() => loadSettings());
  const [history, setHistory] = useState<DictationEntry[]>(() => loadHistory());
  const [providers, setProviders] = useState<ProviderInfo[]>([]);

  const [rawText, setRawText] = useState('');
  const [organizedText, setOrganizedText] = useState('');
  const [companionText, setCompanionText] = useState('');
  const [companionLanguage, setCompanionLanguage] = useState<OutputLanguage | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [configNotice, setConfigNotice] = useState<string | null>(null);
  const [lastVoiceStyle, setLastVoiceStyle] = useState<DictationStyle | null>(null);
  const [lastVoiceLanguage, setLastVoiceLanguage] = useState<OutputLanguage | null>(null);

  const [copiedMain, setCopiedMain] = useState(false);
  const [copiedCompanion, setCopiedCompanion] = useState(false);
  const [copiedBoth, setCopiedBoth] = useState(false);
  const [copiedRaw, setCopiedRaw] = useState(false);
  const [copiedHistoryId, setCopiedHistoryId] = useState<string | null>(null);
  const [failedAudio, setFailedAudio] = useState<{
    base64: string;
    mimeType: string;
    durationSec: number;
  } | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const recorder = useAudioRecorder();
  const browserSpeech = useBrowserSpeech();

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    let active = true;
    fetchProviders()
      .then((list) => {
        if (!active) return;
        setProviders(list);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load AI providers.');
      });
    return () => {
      active = false;
    };
  }, []);

  // Stream device speech live transcript into raw text box while listening.
  useEffect(() => {
    if (browserSpeech.isListening && browserSpeech.liveTranscript) {
      setRawText(browserSpeech.liveTranscript);
    }
  }, [browserSpeech.isListening, browserSpeech.liveTranscript]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const activeProfile = useMemo(
    () => settings.profiles.find((p) => p.id === settings.activeProfileId) ?? null,
    [settings.profiles, settings.activeProfileId],
  );

  const resolvedProviderId: ProviderId = activeProfile?.providerId ?? settings.providerId;

  const activeProvider = useMemo(
    () => providers.find((p) => p.id === resolvedProviderId),
    [providers, resolvedProviderId],
  );

  const resolvedModel =
    activeProfile?.model ||
    settings.models[resolvedProviderId] ||
    activeProvider?.defaultModel ||
    '';

  const isListening =
    settings.speechEngine === 'device_speech'
      ? browserSpeech.isListening
      : recorder.isRecording;

  const activeDurationSec =
    settings.speechEngine === 'device_speech'
      ? browserSpeech.durationSec
      : recorder.durationSec;

  const triggerMainCopyFeedback = useCallback(() => {
    setCopiedMain(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedMain(false);
    }, 1800);
  }, []);

  const showNotice = useCallback((message: string) => {
    setConfigNotice(message);
    window.setTimeout(() => {
      setConfigNotice((current) => (current === message ? null : current));
    }, 2800);
  }, []);

  const handleCopyOrganized = useCallback(async () => {
    const ok = await copyToClipboard(organizedText);
    if (ok) triggerMainCopyFeedback();
  }, [organizedText, triggerMainCopyFeedback]);

  const handleCopyCompanion = useCallback(async () => {
    const ok = await copyToClipboard(companionText);
    if (!ok) return;
    setCopiedCompanion(true);
    window.setTimeout(() => setCopiedCompanion(false), 1800);
  }, [companionText]);

  const handleCopyBoth = useCallback(async () => {
    const parts = [organizedText.trim(), companionText.trim()].filter(Boolean);
    if (parts.length === 0) return;
    const ok = await copyToClipboard(parts.join('\n\n'));
    if (!ok) return;
    setCopiedBoth(true);
    window.setTimeout(() => setCopiedBoth(false), 1800);
  }, [organizedText, companionText]);

  const handleCopyRaw = useCallback(async () => {
    const ok = await copyToClipboard(rawText);
    if (!ok) return;
    setCopiedRaw(true);
    window.setTimeout(() => setCopiedRaw(false), 1800);
  }, [rawText]);

  const handleCopyEntry = useCallback(async (text: string, id: string) => {
    const ok = await copyToClipboard(text);
    if (!ok) return;
    setCopiedHistoryId(id);
    window.setTimeout(() => {
      setCopiedHistoryId((current) => (current === id ? null : current));
    }, 1600);
  }, []);

  const pushHistory = useCallback(
    (entry: Omit<DictationEntry, 'id' | 'createdAt' | 'wordCount'>) => {
      const next: DictationEntry = {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        wordCount: countWords(entry.organizedText),
      };
      setHistory((prev) => trimHistoryKeepingPins([next, ...prev]));
    },
    [],
  );

  const organizeTextWithActiveAi = useCallback(
    async (sourceText: string, durationSec: number) => {
      const trimmed = sourceText.trim();
      if (!trimmed) return;
      setIsProcessing(true);
      setProcessingLabel('Organizing...');
      setErrorMessage(null);
      try {
        const result = await submitTextOrganization({
          rawText: trimmed,
          providerId: resolvedProviderId,
          model: resolvedModel,
          style: settings.style,
          language: settings.language,
          dictionary: settings.dictionary,
          customInstruction: settings.customInstruction,
        });
        const appliedStyle = result.detectedStyle ?? settings.style;
        const appliedLanguage = result.detectedLanguage ?? settings.language;
        const nextCompanion = result.companionText?.trim() ?? '';
        setRawText(trimmed);
        setOrganizedText(result.organizedText);
        setCompanionText(nextCompanion);
        setCompanionLanguage(nextCompanion ? (result.companionLanguage ?? null) : null);
        setLastVoiceStyle(result.detectedStyle && result.detectedStyle !== settings.style ? result.detectedStyle : null);
        setLastVoiceLanguage(result.detectedLanguage && result.detectedLanguage !== settings.language ? result.detectedLanguage : null);

        if (isTauriDesktop() && settings.autoCopy) {
          const pasted = await pasteTextAtCursor(result.organizedText);
          if (pasted) triggerMainCopyFeedback();
        } else if (settings.autoCopy) {
          const copied = await copyToClipboard(result.organizedText);
          if (copied) triggerMainCopyFeedback();
        }

        if (settings.soundCues) playDoneCue();

        const providerLabel =
          activeProfile?.label ||
          providers.find((p) => p.id === result.organizerUsed)?.name ||
          result.organizerUsed;

        pushHistory({
          rawText: trimmed,
          organizedText: result.organizedText,
          companionText: nextCompanion || undefined,
          companionLanguage: nextCompanion ? result.companionLanguage : undefined,
          style: appliedStyle,
          language: appliedLanguage,
          providerId: result.organizerUsed,
          providerName: providerLabel,
          model: result.modelUsed,
          durationSec,
        });
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to organize text.');
      } finally {
        setIsProcessing(false);
        setProcessingLabel('');
      }
    },
    [
      activeProfile,
      providers,
      pushHistory,
      resolvedModel,
      resolvedProviderId,
      settings.autoCopy,
      settings.customInstruction,
      settings.dictionary,
      settings.language,
      settings.soundCues,
      settings.style,
      triggerMainCopyFeedback,
    ],
  );

  const processAudioPayload = useCallback(
    async (audioBase64: string, mimeType: string, durationSec: number) => {
      setIsProcessing(true);
      setProcessingLabel('Organizing...');
      setErrorMessage(null);
      try {
        const result = await submitAudioDictation({
          audioBase64,
          mimeType,
          providerId: resolvedProviderId,
          model: resolvedModel,
          style: settings.style,
          language: settings.language,
          dictionary: settings.dictionary,
          customInstruction: settings.customInstruction,
        });
        const appliedStyle = result.detectedStyle ?? settings.style;
        const appliedLanguage = result.detectedLanguage ?? settings.language;
        const nextCompanion = result.companionText?.trim() ?? '';
        setRawText(result.rawText);
        setOrganizedText(result.organizedText);
        setCompanionText(nextCompanion);
        setCompanionLanguage(nextCompanion ? (result.companionLanguage ?? null) : null);
        setLastVoiceStyle(result.detectedStyle && result.detectedStyle !== settings.style ? result.detectedStyle : null);
        setLastVoiceLanguage(result.detectedLanguage && result.detectedLanguage !== settings.language ? result.detectedLanguage : null);

        if (isTauriDesktop() && settings.autoCopy) {
          const pasted = await pasteTextAtCursor(result.organizedText);
          if (pasted) triggerMainCopyFeedback();
        } else if (settings.autoCopy) {
          const copied = await copyToClipboard(result.organizedText);
          if (copied) triggerMainCopyFeedback();
        }

        if (settings.soundCues) playDoneCue();
        setFailedAudio(null);

        const providerLabel =
          activeProfile?.label ||
          providers.find((p) => p.id === result.organizerUsed)?.name ||
          result.organizerUsed;

        pushHistory({
          rawText: result.rawText,
          organizedText: result.organizedText,
          companionText: nextCompanion || undefined,
          companionLanguage: nextCompanion ? result.companionLanguage : undefined,
          style: appliedStyle,
          language: appliedLanguage,
          providerId: result.organizerUsed,
          providerName: providerLabel,
          model: result.modelUsed,
          durationSec,
        });
      } catch (err) {
        setFailedAudio({ base64: audioBase64, mimeType, durationSec });
        setErrorMessage(err instanceof Error ? err.message : 'Failed to process recording.');
      } finally {
        setIsProcessing(false);
        setProcessingLabel('');
      }
    },
    [
      activeProfile,
      providers,
      pushHistory,
      resolvedModel,
      resolvedProviderId,
      settings.autoCopy,
      settings.customInstruction,
      settings.dictionary,
      settings.language,
      settings.soundCues,
      settings.style,
      triggerMainCopyFeedback,
    ],
  );

  const handleToggleRecording = useCallback(async () => {
    if (isProcessing) return;

    if (settings.speechEngine === 'device_speech') {
      if (browserSpeech.isListening) {
        if (settings.soundCues) playStopCue();
        const result = await browserSpeech.stop();
        if (!result.text) {
          setErrorMessage('No speech detected. Try speaking again or switch to AI Audio mode.');
          return;
        }
        setRawText(result.text);
        await organizeTextWithActiveAi(result.text, result.durationSec);
      } else {
        setErrorMessage(null);
        setFailedAudio(null);
        recorder.setError(null);
        if (settings.soundCues) playStartCue();
        browserSpeech.start(settings.speechLocale);
      }
      return;
    }

    if (recorder.isRecording) {
      if (settings.soundCues) playStopCue();
      const recorded = await recorder.stop();
      if (!recorded) {
        setErrorMessage('Recording was too short. Speak for at least a second.');
        return;
      }
      await processAudioPayload(recorded.base64, recorded.mimeType, recorded.durationSec);
    } else {
      setErrorMessage(null);
      setFailedAudio(null);
      browserSpeech.setError(null);
      if (settings.soundCues) playStartCue();
      await recorder.start();
    }
  }, [
    browserSpeech,
    isProcessing,
    organizeTextWithActiveAi,
    processAudioPayload,
    recorder,
    settings.soundCues,
    settings.speechEngine,
    settings.speechLocale,
  ]);

  const handleCancelRecording = useCallback(() => {
    if (settings.speechEngine === 'device_speech') {
      browserSpeech.cancel();
    } else {
      recorder.cancel();
    }
  }, [browserSpeech, recorder, settings.speechEngine]);

  const handleRetryAudio = useCallback(async () => {
    if (!failedAudio || isProcessing) return;
    await processAudioPayload(failedAudio.base64, failedAudio.mimeType, failedAudio.durationSec);
  }, [failedAudio, isProcessing, processAudioPayload]);

  const handleUploadAudio = useCallback(
    async (file: File) => {
      if (isProcessing || isListening) return;
      if (file.size > 13 * 1024 * 1024) {
        setErrorMessage('Audio file is too large. Please keep files under 13 MB.');
        return;
      }
      setIsProcessing(true);
      setProcessingLabel('Uploading...');
      setErrorMessage(null);
      try {
        const base64 = await fileToBase64(file);
        const mimeType = file.type || 'audio/mpeg';
        await processAudioPayload(base64, mimeType, 0);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to read audio file.');
        setIsProcessing(false);
        setProcessingLabel('');
      }
    },
    [isListening, isProcessing, processAudioPayload],
  );

  const handleOrganizeRawText = useCallback(async () => {
    const source = rawText.trim() || organizedText.trim();
    if (!source || isProcessing) return;
    await organizeTextWithActiveAi(source, 0);
  }, [isProcessing, organizeTextWithActiveAi, organizedText, rawText]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape' && isListening) {
        event.preventDefault();
        handleCancelRecording();
        return;
      }
      if (activeTab !== 'dictate') return;
      if (event.code !== 'Space' || event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      void handleToggleRecording();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, handleCancelRecording, handleToggleRecording, isListening]);

  // Listen to native Windows global shortcut (Ctrl+Shift+Space) dispatched from Rust/Tauri.
  useEffect(() => {
    const onGlobalHotkey = () => {
      setActiveTab('dictate');
      void handleToggleRecording();
    };
    window.addEventListener('kow-hotkey-toggle', onGlobalHotkey);
    return () => window.removeEventListener('kow-hotkey-toggle', onGlobalHotkey);
  }, [handleToggleRecording]);

  const handleUpdateStyle = (style: DictationStyle) => {
    setSettings((prev) => ({ ...prev, style }));
  };

  const handleUpdateLanguage = (language: OutputLanguage) => {
    setSettings((prev) => ({ ...prev, language }));
  };

  const handleSelectProvider = (providerId: ProviderId) => {
    setSettings((prev) => ({ ...prev, providerId, activeProfileId: null }));
    setErrorMessage(null);
  };

  const handleChangeModel = (providerId: ProviderId, model: string) => {
    setSettings((prev) => ({
      ...prev,
      models: { ...prev.models, [providerId]: model },
    }));
  };

  const handleAddProfile = (profile: Omit<CustomAiProfile, 'id'>) => {
    const id = `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setSettings((prev) => ({
      ...prev,
      profiles: [{ ...profile, id }, ...prev.profiles].slice(0, 20),
      activeProfileId: id,
      providerId: profile.providerId,
    }));
    showNotice(`Saved and activated "${profile.label}".`);
  };

  const handleSelectProfile = (profileId: string) => {
    setSettings((prev) => {
      const target = prev.profiles.find((p) => p.id === profileId);
      if (!target) return prev;
      return { ...prev, activeProfileId: profileId, providerId: target.providerId };
    });
    setErrorMessage(null);
  };

  const handleDeleteProfile = (profileId: string) => {
    setSettings((prev) => ({
      ...prev,
      profiles: prev.profiles.filter((p) => p.id !== profileId),
      activeProfileId: prev.activeProfileId === profileId ? null : prev.activeProfileId,
    }));
  };

  const handleChangeSpeechEngine = (speechEngine: SpeechEngine) => {
    recorder.cancel();
    browserSpeech.cancel();
    setErrorMessage(null);
    recorder.setError(null);
    browserSpeech.setError(null);
    setSettings((prev) => ({ ...prev, speechEngine }));
  };

  const handleAddWord = (word: string) => {
    setSettings((prev) => {
      const exists = prev.dictionary.some((w) => w.toLowerCase() === word.toLowerCase());
      if (exists || prev.dictionary.length >= 60) return prev;
      return { ...prev, dictionary: [...prev.dictionary, word] };
    });
  };

  const handleRemoveWord = (word: string) => {
    setSettings((prev) => ({
      ...prev,
      dictionary: prev.dictionary.filter((w) => w !== word),
    }));
  };

  const handleExportConfig = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kow-config.json';
    link.click();
    URL.revokeObjectURL(url);
    showNotice('Exported kow-config.json (no API keys included).');
  };

  const handleImportConfig = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const clean = sanitizeImportedSettings(parsed);
      setSettings(clean);
      showNotice('Imported your AI profiles and settings.');
    } catch {
      setErrorMessage('Invalid config file. Please select a valid kow-config.json file.');
    }
  };

  const handleLoadEntry = (entry: DictationEntry) => {
    setRawText(entry.rawText);
    setOrganizedText(entry.organizedText);
    setCompanionText(entry.companionText ?? '');
    setCompanionLanguage(entry.companionLanguage ?? null);
    setLastVoiceStyle(null);
    setLastVoiceLanguage(entry.language !== settings.language ? entry.language : null);
    setErrorMessage(null);
    setActiveTab('dictate');
  };

  const handleTogglePinEntry = (id: string) => {
    setHistory((prev) =>
      trimHistoryKeepingPins(
        prev.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item)),
      ),
    );
  };

  const handleExportHistory = () => {
    if (history.length === 0) return;
    const sections = history.map((entry) => {
      const header = `## ${entry.pinned ? '[Pinned] ' : ''}${entry.style} · ${entry.createdAt}`;
      const body = entry.companionText
        ? `${entry.organizedText}\n\n---\n${entry.companionText}`
        : entry.organizedText;
      return `${header}\n\n${body}`;
    });
    const blob = new Blob([sections.join('\n\n====================\n\n')], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kow-history.md';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteEntry = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const combinedError =
    errorMessage ||
    (settings.speechEngine === 'device_speech' ? browserSpeech.error : recorder.error);

  const headerCopyLabel = useMemo(() => {
    if (!companionText.trim()) return 'Copy Output';
    const langId = lastVoiceLanguage ?? settings.language;
    const label = LANGUAGE_OPTIONS.find((l) => l.id === langId)?.label;
    return langId !== 'auto' && label ? `Copy ${label}` : 'Copy Output';
  }, [companionText, lastVoiceLanguage, settings.language]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--kow-background)] text-[var(--kow-text)] transition-colors">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        hasCopyableText={organizedText.trim().length > 0}
        copiedLatest={copiedMain}
        copyLabel={headerCopyLabel}
        onCopyLatest={handleCopyOrganized}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-7 sm:py-9">
        {activeTab === 'dictate' && (
          <DictateView
            settings={settings}
            activeProvider={activeProvider}
            activeProfileLabel={activeProfile?.label ?? null}
            activeModel={resolvedModel}
            isRecording={isListening}
            isProcessing={isProcessing}
            processingLabel={processingLabel}
            durationSec={activeDurationSec}
            audioLevelRef={recorder.levelRef}
            rawText={rawText}
            organizedText={organizedText}
            companionText={companionText}
            companionLanguage={companionLanguage}
            detectedStyle={lastVoiceStyle}
            detectedLanguage={lastVoiceLanguage}
            errorMessage={combinedError}
            copiedState={copiedMain}
            copiedCompanionState={copiedCompanion}
            copiedBothState={copiedBoth}
            copiedRawState={copiedRaw}
            hasRetryAudio={failedAudio !== null}
            onToggleRecording={handleToggleRecording}
            onCancelRecording={handleCancelRecording}
            onRetryAudio={handleRetryAudio}
            onUploadAudio={handleUploadAudio}
            onUpdateStyle={handleUpdateStyle}
            onUpdateLanguage={handleUpdateLanguage}
            onToggleAutoCopy={() =>
              setSettings((prev) => ({ ...prev, autoCopy: !prev.autoCopy }))
            }
            onChangeRawText={setRawText}
            onChangeOrganizedText={setOrganizedText}
            onChangeCompanionText={setCompanionText}
            onOrganizeRawText={handleOrganizeRawText}
            onCopyOrganized={handleCopyOrganized}
            onCopyCompanion={handleCopyCompanion}
            onCopyBoth={handleCopyBoth}
            onCopyRaw={handleCopyRaw}
            onClearAll={() => {
              setRawText('');
              setOrganizedText('');
              setCompanionText('');
              setCompanionLanguage(null);
              setLastVoiceStyle(null);
              setLastVoiceLanguage(null);
              setFailedAudio(null);
              setErrorMessage(null);
              recorder.setError(null);
              browserSpeech.setError(null);
            }}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            entries={history}
            onCopyEntry={handleCopyEntry}
            copiedId={copiedHistoryId}
            onLoadEntry={handleLoadEntry}
            onTogglePin={handleTogglePinEntry}
            onDeleteEntry={handleDeleteEntry}
            onExportHistory={handleExportHistory}
            onClearHistory={() => setHistory((prev) => prev.filter((item) => item.pinned))}
            onGoToDictate={() => setActiveTab('dictate')}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            providers={providers}
            settings={settings}
            deviceSpeechSupported={browserSpeech.supported}
            onSelectProvider={handleSelectProvider}
            onChangeModel={handleChangeModel}
            onAddProfile={handleAddProfile}
            onSelectProfile={handleSelectProfile}
            onDeleteProfile={handleDeleteProfile}
            onChangeSpeechEngine={handleChangeSpeechEngine}
            onChangeSpeechLocale={(speechLocale) =>
              setSettings((prev) => ({ ...prev, speechLocale }))
            }
            onChangeCustomInstruction={(customInstruction) =>
              setSettings((prev) => ({ ...prev, customInstruction }))
            }
            onToggleKeepRaw={() =>
              setSettings((prev) => ({ ...prev, keepRawTranscript: !prev.keepRawTranscript }))
            }
            onToggleSoundCues={() =>
              setSettings((prev) => ({ ...prev, soundCues: !prev.soundCues }))
            }
            onAddWord={handleAddWord}
            onRemoveWord={handleRemoveWord}
            onExportConfig={handleExportConfig}
            onImportConfig={handleImportConfig}
            configNotice={configNotice}
          />
        )}
      </main>
    </div>
  );
}
