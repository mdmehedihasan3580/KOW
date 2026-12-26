export type ProviderId = 'gemini' | 'grok' | 'openai' | 'groq' | 'custom';

export type DictationStyle = 'clean' | 'structured' | 'email' | 'chat' | 'bullets';

export type OutputLanguage = 'auto' | 'bn' | 'en' | 'banglish';

export type SpeechEngine = 'ai_audio' | 'device_speech';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  description: string;
  envVar: string;
  supportsAudio: boolean;
  configured: boolean;
  defaultModel: string;
  models: string[];
}

export interface CustomAiProfile {
  id: string;
  label: string;
  providerId: ProviderId;
  model: string;
  /** Portable reference URL used when running via your own Rust/Tauri desktop backend. */
  localEndpointHint?: string;
}

export interface DictationEntry {
  id: string;
  createdAt: string;
  rawText: string;
  organizedText: string;
  style: DictationStyle;
  language: OutputLanguage;
  providerId: ProviderId;
  providerName: string;
  model: string;
  durationSec: number;
  wordCount: number;
}

export interface DictationSettings {
  providerId: ProviderId;
  activeProfileId: string | null;
  profiles: CustomAiProfile[];
  models: Record<ProviderId, string>;
  speechEngine: SpeechEngine;
  speechLocale: 'bn-BD' | 'en-US' | 'en-GB';
  style: DictationStyle;
  language: OutputLanguage;
  customInstruction: string;
  autoCopy: boolean;
  keepRawTranscript: boolean;
  dictionary: string[];
}

export interface TranscribeAndOrganizeResult {
  rawText: string;
  organizedText: string;
  transcriberUsed: ProviderId;
  organizerUsed: ProviderId;
  modelUsed: string;
}

export const STYLE_OPTIONS: Array<{
  id: DictationStyle;
  label: string;
  hint: string;
}> = [
  { id: 'clean', label: 'Clean', hint: 'Removes fillers and fixes grammar while keeping your voice.' },
  { id: 'structured', label: 'Structured', hint: 'Organizes rambling speech into clear, crisp paragraphs.' },
  { id: 'email', label: 'Email', hint: 'Polished, ready-to-send email with a concise subject line.' },
  { id: 'chat', label: 'Chat', hint: 'Short, natural message suitable for WhatsApp, Slack, or Discord.' },
  { id: 'bullets', label: 'Bullets', hint: 'Distills key ideas and action items into a neat bullet list.' },
];

export const LANGUAGE_OPTIONS: Array<{
  id: OutputLanguage;
  label: string;
}> = [
  { id: 'auto', label: 'Auto' },
  { id: 'bn', label: 'বাংলা' },
  { id: 'en', label: 'English' },
  { id: 'banglish', label: 'Banglish' },
];

export const SPEECH_LOCALE_OPTIONS: Array<{
  id: 'bn-BD' | 'en-US' | 'en-GB';
  label: string;
}> = [
  { id: 'bn-BD', label: 'বাংলা (BD)' },
  { id: 'en-US', label: 'English (US)' },
  { id: 'en-GB', label: 'English (UK)' },
];

export const DEFAULT_MODELS: Record<ProviderId, string> = {
  gemini: 'gemini-helium',
  grok: 'grok-3-mini',
  openai: 'gpt-4o-mini',
  groq: 'llama-3.3-70b-versatile',
  custom: '',
};

export const DEFAULT_SETTINGS: DictationSettings = {
  providerId: 'gemini',
  activeProfileId: null,
  profiles: [],
  models: { ...DEFAULT_MODELS },
  speechEngine: 'ai_audio',
  speechLocale: 'bn-BD',
  style: 'clean',
  language: 'auto',
  customInstruction: '',
  autoCopy: true,
  keepRawTranscript: true,
  dictionary: [],
};
