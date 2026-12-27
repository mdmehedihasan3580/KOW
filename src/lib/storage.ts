import {
  DEFAULT_MODELS,
  DEFAULT_SETTINGS,
  type CustomAiProfile,
  type DictationEntry,
  type DictationSettings,
  type ProviderId,
} from '../types';

const SETTINGS_KEY = 'kothaflow_settings_v1';
const HISTORY_KEY = 'kothaflow_history_v1';
const THEME_KEY = 'kothaflow_theme_v1';
const MAX_HISTORY_ITEMS = 50;

const VALID_PROVIDER_IDS: ProviderId[] = ['gemini', 'grok', 'openai', 'groq', 'custom'];

function sanitizeProfiles(raw: unknown): CustomAiProfile[] {
  if (!Array.isArray(raw)) return [];
  const list: CustomAiProfile[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<CustomAiProfile>;
    if (
      typeof candidate.id !== 'string' ||
      typeof candidate.label !== 'string' ||
      !candidate.label.trim() ||
      !candidate.providerId ||
      !VALID_PROVIDER_IDS.includes(candidate.providerId)
    ) {
      continue;
    }
    list.push({
      id: candidate.id.slice(0, 64),
      label: candidate.label.trim().slice(0, 50),
      providerId: candidate.providerId,
      model: typeof candidate.model === 'string' ? candidate.model.trim().slice(0, 80) : DEFAULT_MODELS[candidate.providerId],
      localEndpointHint:
        typeof candidate.localEndpointHint === 'string'
          ? candidate.localEndpointHint.trim().slice(0, 160)
          : undefined,
    });
    if (list.length >= 20) break;
  }
  return list;
}

export function sanitizeImportedSettings(raw: unknown): DictationSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS, models: { ...DEFAULT_MODELS }, profiles: [] };
  }
  const parsed = raw as Partial<DictationSettings>;
  const providerId: ProviderId =
    parsed.providerId && VALID_PROVIDER_IDS.includes(parsed.providerId)
      ? parsed.providerId
      : DEFAULT_SETTINGS.providerId;
  const profiles = sanitizeProfiles(parsed.profiles);

  return {
    ...DEFAULT_SETTINGS,
    providerId,
    activeProfileId:
      typeof parsed.activeProfileId === 'string' &&
      profiles.some((p) => p.id === parsed.activeProfileId)
        ? parsed.activeProfileId
        : null,
    profiles,
    models: {
      ...DEFAULT_MODELS,
      ...(parsed.models && typeof parsed.models === 'object' ? parsed.models : {}),
    },
    speechEngine: parsed.speechEngine === 'device_speech' ? 'device_speech' : 'ai_audio',
    speechLocale:
      parsed.speechLocale === 'en-US' || parsed.speechLocale === 'en-GB'
        ? parsed.speechLocale
        : 'bn-BD',
    style:
      parsed.style === 'clean' ||
      parsed.style === 'structured' ||
      parsed.style === 'email' ||
      parsed.style === 'chat' ||
      parsed.style === 'bullets' ||
      parsed.style === 'ai_command'
        ? parsed.style
        : 'clean',
    language:
      parsed.language === 'auto' ||
      parsed.language === 'bn' ||
      parsed.language === 'en' ||
      parsed.language === 'banglish'
        ? parsed.language
        : 'auto',
    customInstruction:
      typeof parsed.customInstruction === 'string'
        ? parsed.customInstruction.slice(0, 600)
        : '',
    autoCopy: typeof parsed.autoCopy === 'boolean' ? parsed.autoCopy : true,
    keepRawTranscript:
      typeof parsed.keepRawTranscript === 'boolean' ? parsed.keepRawTranscript : true,
    soundCues: typeof parsed.soundCues === 'boolean' ? parsed.soundCues : true,
    dictionary: Array.isArray(parsed.dictionary)
      ? parsed.dictionary
          .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
          .map((w) => w.trim().slice(0, 60))
          .slice(0, 60)
      : [],
  };
}

export function loadSettings(): DictationSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return sanitizeImportedSettings(null);
    return sanitizeImportedSettings(JSON.parse(raw));
  } catch {
    return sanitizeImportedSettings(null);
  }
}

export function saveSettings(settings: DictationSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors in restricted environments.
  }
}

export function trimHistoryKeepingPins(entries: DictationEntry[]): DictationEntry[] {
  const pinned: DictationEntry[] = [];
  const regular: DictationEntry[] = [];
  for (const entry of entries) {
    if (entry.pinned) {
      pinned.push(entry);
    } else if (regular.length < MAX_HISTORY_ITEMS) {
      regular.push(entry);
    }
  }
  return [...pinned, ...regular];
}

export function loadHistory(): DictationEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? trimHistoryKeepingPins(parsed) : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: DictationEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(trimHistoryKeepingPins(entries)));
  } catch {
    // Ignore quota errors in restricted environments.
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage read failure.
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage write failure.
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRelativeTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '';
  }
}
