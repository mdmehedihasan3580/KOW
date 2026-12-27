import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_MODELS,
  type DictationStyle,
  type OutputLanguage,
  type ProviderId,
  type ProviderInfo,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Allowed audio MIME types for transcription requests.
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/m4a',
  'audio/x-m4a',
  'audio/flac',
  'audio/aac',
]);

const VALID_PROVIDERS = new Set<ProviderId>(['gemini', 'grok', 'openai', 'groq', 'custom']);
const VALID_STYLES = new Set<DictationStyle>(['clean', 'structured', 'email', 'chat', 'bullets', 'ai_command']);
const VALID_LANGUAGES = new Set<OutputLanguage>(['auto', 'bn', 'en', 'banglish']);

const MAX_AUDIO_BASE64_BYTES = 18 * 1024 * 1024; // ~13.5 MB binary audio
const MAX_RAW_TEXT_CHARS = 24000;
const MAX_DICTIONARY_WORDS = 60;
const MAX_DICT_WORD_LEN = 60;
const PROVIDER_TIMEOUT_MS = 45000;

const GEMINI_FAST_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_PRIMARY_TIMEOUT_MS = 12000;
const GEMINI_FALLBACK_TIMEOUT_MS = 18000;

// Shared server-side Gemini clients (never exposed to browser).
let geminiClient: GoogleGenAI | null = null;
let geminiAudioClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: GEMINI_FALLBACK_TIMEOUT_MS,
      },
    });
  }
  return geminiClient;
}

function getGeminiAudioClient(): GoogleGenAI {
  if (!geminiAudioClient) {
    geminiAudioClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: GEMINI_FALLBACK_TIMEOUT_MS,
      },
    });
  }
  return geminiAudioClient;
}

function isNonEmptyEnv(key: string): boolean {
  const val = process.env[key];
  return typeof val === 'string' && val.trim().length > 0;
}

function getProviders(): ProviderInfo[] {
  const customModel = process.env.CUSTOM_AI_MODEL?.trim() || 'custom-model';
  return [
    {
      id: 'gemini',
      name: 'Gemini',
      description: 'Native audio transcription and fast multilingual text organization (Bengali, English, Banglish).',
      envVar: 'GEMINI_API_KEY',
      supportsAudio: true,
      configured: isNonEmptyEnv('GEMINI_API_KEY'),
      defaultModel: DEFAULT_MODELS.gemini,
      models: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'],
    },
    {
      id: 'grok',
      name: 'Grok (xAI)',
      description: 'Rewrites and structures transcripts with xAI Grok models via OpenAI-compatible chat API.',
      envVar: 'XAI_API_KEY',
      supportsAudio: false,
      configured: isNonEmptyEnv('XAI_API_KEY'),
      defaultModel: DEFAULT_MODELS.grok,
      models: ['grok-3-mini', 'grok-3', 'grok-2-latest'],
    },
    {
      id: 'openai',
      name: 'OpenAI',
      description: 'Supports Whisper audio transcription and GPT-4o text polishing.',
      envVar: 'OPENAI_API_KEY',
      supportsAudio: true,
      configured: isNonEmptyEnv('OPENAI_API_KEY'),
      defaultModel: DEFAULT_MODELS.openai,
      models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    },
    {
      id: 'groq',
      name: 'Groq',
      description: 'Ultra-low-latency Whisper transcription and Llama text cleanup.',
      envVar: 'GROQ_API_KEY',
      supportsAudio: true,
      configured: isNonEmptyEnv('GROQ_API_KEY'),
      defaultModel: DEFAULT_MODELS.groq,
      models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    },
    {
      id: 'custom',
      name: 'Custom / Local AI',
      description: 'Connect any OpenAI-compatible endpoint (Ollama, OpenRouter, DeepSeek, Mistral, LM Studio).',
      envVar: 'CUSTOM_AI_BASE_URL',
      supportsAudio: false,
      configured: isNonEmptyEnv('CUSTOM_AI_BASE_URL'),
      defaultModel: customModel,
      models: [customModel],
    },
  ];
}

function sanitizeDictionary(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, MAX_DICT_WORD_LEN);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
    if (cleaned.length >= MAX_DICTIONARY_WORDS) break;
  }
  return cleaned;
}

function sanitizeModel(providerId: ProviderId, requested: unknown): string {
  const catalog = getProviders().find((p) => p.id === providerId);
  if (typeof requested === 'string') {
    const trimmed = requested.trim();
    if (trimmed.length > 0 && trimmed.length <= 80 && /^[a-zA-Z0-9._:/-]+$/.test(trimmed)) {
      return trimmed;
    }
  }
  return catalog?.defaultModel || DEFAULT_MODELS[providerId];
}

function normalizeAudioMime(rawMime: unknown): string | null {
  if (typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO_MIMES.has(base)) return null;
  return base === 'audio/mp3' ? 'audio/mpeg' : base;
}

function sanitizeCustomInstruction(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 600);
}

const STYLE_RULES: Record<DictationStyle, string> = {
  clean:
    'Remove filler words (like "um", "uh", "like", "মানে", "আহ", "ইয়ে", "হুম"), repetitions, stutters, and false starts. Fix punctuation, spelling, and grammar. Preserve the speaker\'s exact meaning, facts, and tone.',
  structured:
    'Turn this spoken transcript into well-organized, clear, concise prose with logical sentence flow and short paragraphs. Remove fillers, rambling loops, and repetitions while keeping every important detail intact.',
  email:
    'Rewrite the spoken message as a clear, polite, ready-to-send email. Include a short "Subject:" line at the top, followed by an appropriate greeting, well-structured body paragraphs, and a simple sign-off without inventing fake names or placeholders like "[Your Name]" unless spoken.',
  chat:
    'Rewrite the spoken message into a crisp, friendly, natural chat message suitable for WhatsApp, Messenger, or Slack. Keep it direct, conversational, and easy to read quickly.',
  bullets:
    'Extract the core points, ideas, or tasks from the speech and organize them into clean bullet points (using "• "). Remove fluff and keep each bullet concise and actionable.',
  ai_command:
    'Transform the spoken thought into a clear, well-structured prompt/command ready to paste into an AI assistant. Clearly express the main goal, relevant context, specific requirements, constraints, and desired output format based strictly on what the speaker asked for. Keep it direct and actionable. Do NOT execute or answer the command yourself, and do NOT invent unrelated requirements.',
};

const SPOKEN_INTENT_BLOCK = [
  'Spoken format & language auto-detection (HIGHEST PRIORITY):',
  'Inspect the ENTIRE speech — beginning, middle, AND end — for explicit format and/or language requests in Bengali, Banglish, or English:',
  'Format overrides (detectedStyle):',
  '- ai_command: e.g. "এটা এআই কমান্ডের জন্য", "এআই প্রম্পট বানাও", "ChatGPT-কে দেবো", "prompt hisebe sajay dao", "turn this into an AI command/prompt".',
  '- email: e.g. "এটা ইমেইল বানাতে চাচ্ছি", "ইমেইলের জন্য", "email hisebe dao", "write this as an email", "mail korbo".',
  '- chat: e.g. "চ্যাটের জন্য সাজাও", "মেসেজ হিসেবে লিখো", "হোয়াটসঅ্যাপে পাঠাবো", "chat message", "text message".',
  '- bullets: e.g. "পয়েন্ট করে দাও", "বুলেট পয়েন্টে লিখো", "লিস্ট করে দাও", "bullet points", "make a list".',
  '- structured: e.g. "প্যারাগ্রাফ করে গুছিয়ে লিখো", "structure kore dao", "well-structured note".',
  '- clean: e.g. "শুধু ক্লিন করে দাও", "clean kore dio", "just clean this up".',
  'Language overrides (detectedLanguage):',
  '- en: e.g. "ইংলিশে করে দাও", "কমান্ডটা ইংলিশে কইরো", "ইংরেজিতে লিখো", "ইংলিশে দাও", "English e dao", "English e kore dao", "write this in English", "translate to English". Even if the rest of the speech is in Bengali, translate and write the ENTIRE final organized output strictly in natural, clear English.',
  '- bn: e.g. "বাংলায় করে দাও", "বাংলায় লিখো", "Banglay dao", "in Bengali". Write the final output strictly in natural Bengali script (বাংলা).',
  '- banglish: e.g. "বাংলিশে করে দাও", "বাংলিশে লিখো", "Banglish e dao", "write in Banglish". Write the final output in readable Banglish (Bengali in Latin letters).',
  'CRITICAL RULES:',
  '1. If an explicit format request is found, apply THAT format rule and report it in detectedStyle; otherwise use the default selected style.',
  '2. If an explicit language request is found ANYWHERE in the speech, override the default language rule, write/translate the entire organized output in THAT language, and report it in detectedLanguage; otherwise follow the default language rule and report it in detectedLanguage.',
  '3. REMOVE all spoken format/language meta-instruction phrases (e.g. "কমান্ডটা ইংলিশে কইরো", "এটা ইমেইল বানাতে চাচ্ছি", "ইংলিশে করে দাও") from the final organized text so only the actual content remains.',
  '4. BILINGUAL COMPANION: Whenever the final organized output language differs from the primary language the user spoke (for example: user spoke Bengali and output is English, OR spoke English and output is Bengali, OR requested Banglish), ALSO write the exact same clean, organized version (with the same format rule, fillers and meta-commands removed) in the user\'s original spoken language inside "companionText", and set "companionLanguage" to that original language ("bn" or "en"). If no translation occurred (same language as spoken), set "companionText" to "" and "companionLanguage" to "auto".',
].join('\n');

function normalizeDetectedStyle(value: unknown, fallback: DictationStyle): DictationStyle {
  if (typeof value === 'string' && VALID_STYLES.has(value as DictationStyle)) {
    return value as DictationStyle;
  }
  return fallback;
}

function normalizeDetectedLanguage(value: unknown, fallback: OutputLanguage): OutputLanguage {
  if (typeof value === 'string' && VALID_LANGUAGES.has(value as OutputLanguage)) {
    return value as OutputLanguage;
  }
  return fallback;
}

function extractInlineMetaTags(
  text: string,
  fallbackStyle: DictationStyle,
  fallbackLanguage: OutputLanguage,
): { text: string; detectedStyle: DictationStyle; detectedLanguage: OutputLanguage } {
  let remaining = text.trim();
  let detectedStyle = fallbackStyle;
  let detectedLanguage = fallbackLanguage;

  const styleMatch = remaining.match(/^\s*\[\[STYLE:([a-z_]+)\]\]\s*/i);
  if (styleMatch) {
    const candidate = styleMatch[1].toLowerCase() as DictationStyle;
    if (VALID_STYLES.has(candidate)) detectedStyle = candidate;
    remaining = remaining.slice(styleMatch[0].length);
  }
  const langMatch = remaining.match(/^\s*\[\[LANG:([a-z_]+)\]\]\s*/i);
  if (langMatch) {
    const candidate = langMatch[1].toLowerCase() as OutputLanguage;
    if (VALID_LANGUAGES.has(candidate)) detectedLanguage = candidate;
    remaining = remaining.slice(langMatch[0].length);
  }
  return { text: remaining.trim(), detectedStyle, detectedLanguage };
}

function buildOrganizerPrompts(
  rawText: string,
  style: DictationStyle,
  language: OutputLanguage,
  dictionary: string[],
  customInstruction: string,
  includeInlineTag = false,
): { systemInstruction: string; userPrompt: string } {
  const languageInstructions: Record<OutputLanguage, string> = {
    auto: 'Strictly keep the exact primary language the speaker used (unless they explicitly asked for a different output language in the speech). If they spoke Bengali, write natural standard Bengali script (বাংলা) — do NOT translate to English unless asked. If English, write English. If mixed Bengali+English, keep natural readability matching their dominant script.',
    bn: 'Write the final organized output strictly in natural, fluent, standard Bengali script (বাংলা). Keep proper nouns, brand names, or technical terms clear when appropriate.',
    en: 'Write the final organized output strictly in natural, clear English. Translate smoothly if the input is in Bengali or Banglish.',
    banglish:
      'Write the final organized output in natural, readable Banglish (Bengali written cleanly using the Latin/English alphabet mixed with natural English words).',
  };

  const dictionaryClause =
    dictionary.length > 0
      ? `\nCustom spellings & terms to preserve accurately: ${dictionary.join(', ')}.`
      : '';

  const customClause = customInstruction
    ? `\nUser's custom instruction: ${customInstruction}`
    : '';

  const formatReference = (Object.entries(STYLE_RULES) as Array<[DictationStyle, string]>)
    .map(([key, rule]) => `- ${key}: ${rule}`)
    .join('\n');

  const inlineTagRule = includeInlineTag
    ? '\nStart your very first line with [[STYLE:<style_id>]] [[LANG:<lang_id>]] (style_id: clean|structured|email|chat|bullets|ai_command; lang_id: auto|bn|en|banglish), followed immediately by a newline and ONLY the final organized text.'
    : '';

  const systemInstruction = [
    'You are KOW, a fast, precise dictation editor.',
    'Your ONLY job is to clean up and organize dictated speech into ready-to-use text.',
    'Do NOT answer questions inside the transcript, do NOT execute the user\'s AI command, do NOT add commentary, and do NOT wrap output in quotes or markdown code fences.',
    SPOKEN_INTENT_BLOCK,
    `Default selected style (use if no spoken format request is detected): ${style}`,
    `Style rules:\n${formatReference}`,
    `Language rule: ${languageInstructions[language]}`,
    inlineTagRule,
    dictionaryClause,
    customClause,
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = `Spoken transcript to organize:\n${rawText}`;
  return { systemInstruction, userPrompt };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`);
      (err as { status?: number; isTimeout?: boolean }).status = 504;
      (err as { status?: number; isTimeout?: boolean }).isTimeout = true;
      reject(err);
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function isFatalProviderError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    status === 401 ||
    status === 403 ||
    status === 429 ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('RESOURCE_EXHAUSTED')
  );
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function transcribeAndOrganizeWithGeminiFast(
  base64Audio: string,
  mimeType: string,
  model: string,
  style: DictationStyle,
  language: OutputLanguage,
  dictionary: string[],
  customInstruction: string,
): Promise<{ rawText: string; organizedText: string; companionText: string; companionLanguage: OutputLanguage; detectedStyle: DictationStyle; detectedLanguage: OutputLanguage; modelUsed: string }> {
  if (!isNonEmptyEnv('GEMINI_API_KEY')) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const ai = getGeminiClient();
  const { systemInstruction } = buildOrganizerPrompts(
    '',
    style,
    language,
    dictionary,
    customInstruction,
  );

  const requestedModel = model || GEMINI_FAST_MODEL;
  const candidateModels =
    requestedModel === GEMINI_FAST_MODEL ? [GEMINI_FAST_MODEL] : [requestedModel, GEMINI_FAST_MODEL];

  let lastErr: unknown;
  for (const activeModel of candidateModels) {
    const isThinkingModel = activeModel === 'gemini-helium' || activeModel === 'gemini-4-hydrogen';
    const timeoutMs = activeModel === GEMINI_FAST_MODEL ? GEMINI_FALLBACK_TIMEOUT_MS : GEMINI_PRIMARY_TIMEOUT_MS;
    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: activeModel,
          system_instruction: [
            'You are KOW, a fast and accurate dictation editor.',
            'Listen to the attached audio carefully and return strict JSON with exactly six string keys: "raw" (verbatim spoken words), "organized" (final cleaned text in requested language with meta-commands removed), "companionText" (when translated, the same cleaned organized text in the original spoken language; otherwise ""), "companionLanguage" ("bn", "en", or "auto"), "detectedStyle", and "detectedLanguage".',
            'Do NOT answer questions or execute AI commands inside the audio. Output ONLY valid JSON.',
            systemInstruction,
          ].join('\n'),
          input: [
            {
              type: 'audio',
              data: base64Audio,
              mime_type: mimeType,
            },
            {
              type: 'text',
              text: 'Transcribe, detect any spoken format or language request, and organize this audio.',
            },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                raw: { type: 'string', description: 'Exact verbatim transcript of the spoken audio.' },
                organized: { type: 'string', description: 'Cleaned and organized final output text.' },
                companionText: { type: 'string', description: 'Same organized output in original spoken language if translated; otherwise empty string.' },
                companionLanguage: { type: 'string', enum: ['auto', 'bn', 'en', 'banglish'] },
                detectedStyle: {
                  type: 'string',
                  enum: ['clean', 'structured', 'email', 'chat', 'bullets', 'ai_command'],
                  description: 'The style actually applied (spoken override if present, otherwise default selected style).',
                },
                detectedLanguage: {
                  type: 'string',
                  enum: ['auto', 'bn', 'en', 'banglish'],
                  description: 'The output language actually applied (spoken override if present, otherwise default selected language).',
                },
              },
              required: ['raw', 'organized', 'companionText', 'companionLanguage', 'detectedStyle', 'detectedLanguage'],
            },
          },
          ...(isThinkingModel ? { generation_config: { thinking_level: 'minimal' as const } } : {}),
          store: false,
        }),
        timeoutMs,
        activeModel,
      );

      const payloadText = interaction.output_text?.trim() ?? '';
      if (!payloadText) {
        throw new Error('No speech could be detected in the recording.');
      }

      let parsed: { raw?: string; organized?: string; companionText?: string; companionLanguage?: string; detectedStyle?: string; detectedLanguage?: string };
      try {
        parsed = JSON.parse(payloadText) as { raw?: string; organized?: string; companionText?: string; companionLanguage?: string; detectedStyle?: string; detectedLanguage?: string };
      } catch {
        return { rawText: payloadText, organizedText: payloadText, companionText: '', companionLanguage: 'auto', detectedStyle: style, detectedLanguage: language, modelUsed: activeModel };
      }

      const rawText = typeof parsed.raw === 'string' ? parsed.raw.trim() : '';
      const organizedText = typeof parsed.organized === 'string' ? parsed.organized.trim() : rawText;
      const detectedStyle = normalizeDetectedStyle(parsed.detectedStyle, style);
      const detectedLanguage = normalizeDetectedLanguage(parsed.detectedLanguage, language);
      const companionCandidate = typeof parsed.companionText === 'string' ? parsed.companionText.trim() : '';
      const companionText = companionCandidate && companionCandidate !== organizedText ? companionCandidate : '';
      const companionLanguage = companionText ? normalizeDetectedLanguage(parsed.companionLanguage, 'auto') : 'auto';
      if (!organizedText && !rawText) {
        throw new Error('No speech could be detected in the recording.');
      }
      return {
        rawText: rawText || organizedText,
        organizedText: organizedText || rawText,
        companionText,
        companionLanguage,
        detectedStyle,
        detectedLanguage,
        modelUsed: activeModel,
      };
    } catch (err) {
      lastErr = err;
      if (isFatalProviderError(err) || activeModel === GEMINI_FAST_MODEL) {
        throw err;
      }
      // Retry immediately on gemini-3.5-flash-lite if a slower model timed out or stalled.
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Gemini dictation failed.');
}

async function transcribeWithGemini(base64Audio: string, mimeType: string): Promise<string> {
  if (!isNonEmptyEnv('GEMINI_API_KEY')) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const audioAi = getGeminiAudioClient();
  const result = await withTimeout(
    audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: base64Audio,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: 'Transcribe this audio accurately in the exact language spoken (Bengali, English, or mixed Banglish). Output only the transcript.',
        },
      ],
      store: false,
    }),
    GEMINI_FALLBACK_TIMEOUT_MS,
    'gemini-3.5-transcribe',
  );

  const text = result.output_text?.trim() ?? '';
  if (!text) {
    throw new Error('No speech could be detected in the recording.');
  }
  return text;
}

async function transcribeWithOpenAICompatible(
  providerId: 'openai' | 'groq',
  base64Audio: string,
  mimeType: string,
): Promise<string> {
  const isGroq = providerId === 'groq';
  const apiKey = isGroq ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY;
  if (!apiKey?.trim()) {
    throw new Error(`${isGroq ? 'GROQ_API_KEY' : 'OPENAI_API_KEY'} is not configured on the server.`);
  }

  const endpoint = isGroq
    ? 'https://api.groq.com/openai/v1/audio/transcriptions'
    : 'https://api.openai.com/v1/audio/transcriptions';
  const model = isGroq ? 'whisper-large-v3-turbo' : 'whisper-1';

  const extensionMap: Record<string, string> = {
    'audio/webm': 'webm',
    'audio/mp4': 'mp4',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/ogg': 'ogg',
    'audio/m4a': 'm4a',
    'audio/x-m4a': 'm4a',
    'audio/flac': 'flac',
    'audio/aac': 'aac',
  };
  const ext = extensionMap[mimeType] || 'webm';
  const buffer = Buffer.from(base64Audio, 'base64');
  const blob = new Blob([buffer], { type: mimeType });

  const form = new FormData();
  form.append('file', blob, `recording.${ext}`);
  form.append('model', model);

  const response = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: form,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`${isGroq ? 'Groq' : 'OpenAI'} transcription failed (${response.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await response.json()) as { text?: string };
  const text = data.text?.trim() ?? '';
  if (!text) {
    throw new Error('No speech could be detected in the recording.');
  }
  return text;
}

async function transcribeAudio(
  preferredProvider: ProviderId,
  base64Audio: string,
  mimeType: string,
): Promise<{ text: string; transcriberUsed: ProviderId }> {
  const order: Array<'gemini' | 'groq' | 'openai'> = [];
  if (preferredProvider === 'gemini' || preferredProvider === 'groq' || preferredProvider === 'openai') {
    order.push(preferredProvider);
  }
  for (const fallback of ['gemini', 'groq', 'openai'] as const) {
    if (!order.includes(fallback)) order.push(fallback);
  }

  const envMap: Record<'gemini' | 'groq' | 'openai', string> = {
    gemini: 'GEMINI_API_KEY',
    groq: 'GROQ_API_KEY',
    openai: 'OPENAI_API_KEY',
  };

  const chosen = order.find((id) => isNonEmptyEnv(envMap[id]));
  if (!chosen) {
    throw new Error('No audio transcription provider is configured. Set GEMINI_API_KEY, GROQ_API_KEY, or OPENAI_API_KEY on the server.');
  }

  if (chosen === 'gemini') {
    return { text: await transcribeWithGemini(base64Audio, mimeType), transcriberUsed: 'gemini' };
  }
  return {
    text: await transcribeWithOpenAICompatible(chosen, base64Audio, mimeType),
    transcriberUsed: chosen,
  };
}

function validateCustomBaseUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('CUSTOM_AI_BASE_URL must use http:// or https://.');
  }
  if (parsed.hostname === '169.254.169.254' || parsed.hostname === 'metadata.google.internal') {
    throw new Error('Disallowed metadata host in CUSTOM_AI_BASE_URL.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

async function organizeWithOpenAICompatible(
  providerId: Exclude<ProviderId, 'gemini'>,
  model: string,
  systemInstruction: string,
  userPrompt: string,
): Promise<string> {
  let baseUrl = '';
  let apiKey = '';
  let label = '';

  if (providerId === 'grok') {
    baseUrl = 'https://api.x.ai/v1';
    apiKey = process.env.XAI_API_KEY?.trim() || '';
    label = 'Grok (xAI)';
  } else if (providerId === 'openai') {
    baseUrl = 'https://api.openai.com/v1';
    apiKey = process.env.OPENAI_API_KEY?.trim() || '';
    label = 'OpenAI';
  } else if (providerId === 'groq') {
    baseUrl = 'https://api.groq.com/openai/v1';
    apiKey = process.env.GROQ_API_KEY?.trim() || '';
    label = 'Groq';
  } else {
    const rawCustom = process.env.CUSTOM_AI_BASE_URL?.trim() || '';
    if (!rawCustom) {
      throw new Error('CUSTOM_AI_BASE_URL is not configured on the server.');
    }
    baseUrl = validateCustomBaseUrl(rawCustom);
    apiKey = process.env.CUSTOM_AI_API_KEY?.trim() || '';
    label = 'Custom AI';
  }

  if (providerId !== 'custom' && !apiKey) {
    throw new Error(`${label} is not configured on the server.`);
  }

  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`${label} request failed (${response.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) {
    throw new Error(`${label} returned an empty response.`);
  }
  return text;
}

async function organizeText(
  providerId: ProviderId,
  model: string,
  rawText: string,
  style: DictationStyle,
  language: OutputLanguage,
  dictionary: string[],
  customInstruction: string,
): Promise<{ organizedText: string; companionText: string; companionLanguage: OutputLanguage; detectedStyle: DictationStyle; detectedLanguage: OutputLanguage; modelUsed: string }> {
  if (providerId === 'gemini') {
    if (!isNonEmptyEnv('GEMINI_API_KEY')) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    const { systemInstruction, userPrompt } = buildOrganizerPrompts(
      rawText,
      style,
      language,
      dictionary,
      customInstruction,
      false,
    );
    const ai = getGeminiClient();
    const requestedModel = model || GEMINI_FAST_MODEL;
    const candidateModels =
      requestedModel === GEMINI_FAST_MODEL ? [GEMINI_FAST_MODEL] : [requestedModel, GEMINI_FAST_MODEL];

    let lastErr: unknown;
    for (const activeModel of candidateModels) {
      const isThinkingModel = activeModel === 'gemini-helium' || activeModel === 'gemini-4-hydrogen';
      const timeoutMs = activeModel === GEMINI_FAST_MODEL ? GEMINI_FALLBACK_TIMEOUT_MS : GEMINI_PRIMARY_TIMEOUT_MS;
      try {
        const result = await withTimeout(
          ai.interactions.create({
            model: activeModel,
            input: userPrompt,
            system_instruction: [
              systemInstruction,
              'Return strict JSON with exactly five string keys: "organized" (final cleaned text in requested language with meta-commands removed), "companionText" (when translated, the same cleaned organized text in the original spoken language; otherwise ""), "companionLanguage" ("bn", "en", or "auto"), "detectedStyle", and "detectedLanguage".',
            ].join('\n'),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  organized: { type: 'string' },
                  companionText: { type: 'string' },
                  companionLanguage: { type: 'string', enum: ['auto', 'bn', 'en', 'banglish'] },
                  detectedStyle: {
                    type: 'string',
                    enum: ['clean', 'structured', 'email', 'chat', 'bullets', 'ai_command'],
                  },
                  detectedLanguage: {
                    type: 'string',
                    enum: ['auto', 'bn', 'en', 'banglish'],
                  },
                },
                required: ['organized', 'companionText', 'companionLanguage', 'detectedStyle', 'detectedLanguage'],
              },
            },
            ...(isThinkingModel ? { generation_config: { thinking_level: 'minimal' as const } } : {}),
            store: false,
          }),
          timeoutMs,
          activeModel,
        );
        const payload = result.output_text?.trim() ?? '';
        if (!payload) {
          throw new Error('Gemini returned an empty response.');
        }
        try {
          const parsed = JSON.parse(payload) as { organized?: string; companionText?: string; companionLanguage?: string; detectedStyle?: string; detectedLanguage?: string };
          const organizedText = typeof parsed.organized === 'string' && parsed.organized.trim()
            ? parsed.organized.trim()
            : payload;
          const companionCandidate = typeof parsed.companionText === 'string' ? parsed.companionText.trim() : '';
          const companionText = companionCandidate && companionCandidate !== organizedText ? companionCandidate : '';
          const companionLanguage = companionText ? normalizeDetectedLanguage(parsed.companionLanguage, 'auto') : 'auto';
          return {
            organizedText,
            companionText,
            companionLanguage,
            detectedStyle: normalizeDetectedStyle(parsed.detectedStyle, style),
            detectedLanguage: normalizeDetectedLanguage(parsed.detectedLanguage, language),
            modelUsed: activeModel,
          };
        } catch {
          return { organizedText: payload, companionText: '', companionLanguage: 'auto', detectedStyle: style, detectedLanguage: language, modelUsed: activeModel };
        }
      } catch (err) {
        lastErr = err;
        if (isFatalProviderError(err) || activeModel === GEMINI_FAST_MODEL) {
          throw err;
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Gemini organize failed.');
  }

  const { systemInstruction, userPrompt } = buildOrganizerPrompts(
    rawText,
    style,
    language,
    dictionary,
    customInstruction,
    true,
  );
  const rawOutput = await organizeWithOpenAICompatible(providerId, model, systemInstruction, userPrompt);
  const { text: organizedText, detectedStyle, detectedLanguage } = extractInlineMetaTags(rawOutput, style, language);
  return { organizedText: organizedText || rawOutput.trim(), companionText: '', companionLanguage: 'auto', detectedStyle, detectedLanguage, modelUsed: model };
}

function formatErrorMessage(err: unknown): { status: number; message: string } {
  if (err && typeof err === 'object') {
    const maybeStatus = (err as { status?: number }).status;
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (maybeStatus === 401 || maybeStatus === 403 || rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
      return {
        status: 401,
        message: 'API key was rejected by the provider. Check the configured key in Settings > Secrets.',
      };
    }
    if (maybeStatus === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        message: 'Rate limit or quota reached for the selected provider. Wait a moment or switch provider.',
      };
    }
    if (rawMsg.includes('AbortError') || rawMsg.includes('aborted')) {
      return {
        status: 504,
        message: 'The AI provider took too long to respond. Please try again.',
      };
    }
    return {
      status: maybeStatus && maybeStatus >= 400 && maybeStatus < 600 ? maybeStatus : 500,
      message: rawMsg.slice(0, 300),
    };
  }
  return { status: 500, message: 'Unexpected server error.' };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20mb' }));

  // Allow requests from the KOW browser extension (Chrome/Edge/Brave/Firefox) without opening arbitrary websites.
  app.use('/api', (req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    if (
      typeof origin === 'string' &&
      (origin.startsWith('chrome-extension://') || origin.startsWith('moz-extension://'))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // GET /api/providers — lists all supported AI adapters and whether their server env var is set.
  app.get('/api/providers', (_req: Request, res: Response) => {
    res.json({ providers: getProviders() });
  });

  // POST /api/dictate — transcribes audio and organizes the text using the selected AI provider.
  app.post('/api/dictate', async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType, providerId, model, style, language, dictionary, customInstruction } = req.body ?? {};

      if (typeof audioBase64 !== 'string' || audioBase64.trim().length < 16) {
        res.status(400).json({ error: 'Audio data is missing or too short.' });
        return;
      }
      if (audioBase64.length > MAX_AUDIO_BASE64_BYTES) {
        res.status(413).json({ error: 'Audio clip is too large. Keep recordings concise (under ~13 MB).' });
        return;
      }

      const normalizedMime = normalizeAudioMime(mimeType);
      if (!normalizedMime) {
        res.status(400).json({ error: 'Unsupported audio format.' });
        return;
      }

      const safeProvider: ProviderId = VALID_PROVIDERS.has(providerId) ? providerId : 'gemini';
      const safeStyle: DictationStyle = VALID_STYLES.has(style) ? style : 'clean';
      const safeLanguage: OutputLanguage = VALID_LANGUAGES.has(language) ? language : 'auto';
      const safeModel = sanitizeModel(safeProvider, model);
      const safeDict = sanitizeDictionary(dictionary);
      const safeCustomInstruction = sanitizeCustomInstruction(customInstruction);

      const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;

      // Single-step fast path for Gemini (transcribe + detect spoken style + organize in one round-trip).
      if (safeProvider === 'gemini' && isNonEmptyEnv('GEMINI_API_KEY')) {
        try {
          const fast = await transcribeAndOrganizeWithGeminiFast(
            cleanBase64,
            normalizedMime,
            safeModel,
            safeStyle,
            safeLanguage,
            safeDict,
            safeCustomInstruction,
          );
          res.json({
            rawText: fast.rawText,
            organizedText: fast.organizedText,
            companionText: fast.companionText || undefined,
            companionLanguage: fast.companionText ? fast.companionLanguage : undefined,
            detectedStyle: fast.detectedStyle,
            detectedLanguage: fast.detectedLanguage,
            transcriberUsed: 'gemini',
            organizerUsed: 'gemini',
            modelUsed: fast.modelUsed,
          });
          return;
        } catch (fastErr) {
          // Do not double-wait on fatal auth/quota/timeout errors.
          if (isFatalProviderError(fastErr) || (fastErr as { isTimeout?: boolean })?.isTimeout) {
            throw fastErr;
          }
          // Otherwise fall back to dedicated 2-step transcription + organization.
        }
      }

      const { text: rawText, transcriberUsed } = await transcribeAudio(
        safeProvider,
        cleanBase64,
        normalizedMime,
      );

      const organized = await organizeText(
        safeProvider,
        safeModel,
        rawText,
        safeStyle,
        safeLanguage,
        safeDict,
        safeCustomInstruction,
      );

      res.json({
        rawText,
        organizedText: organized.organizedText,
        companionText: organized.companionText || undefined,
        companionLanguage: organized.companionText ? organized.companionLanguage : undefined,
        detectedStyle: organized.detectedStyle,
        detectedLanguage: organized.detectedLanguage,
        transcriberUsed,
        organizerUsed: safeProvider,
        modelUsed: organized.modelUsed,
      });
    } catch (err) {
      const formatted = formatErrorMessage(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // POST /api/organize — re-organizes raw text with any connected provider, style, or language.
  app.post('/api/organize', async (req: Request, res: Response) => {
    try {
      const { rawText, providerId, model, style, language, dictionary, customInstruction } = req.body ?? {};

      if (typeof rawText !== 'string' || !rawText.trim()) {
        res.status(400).json({ error: 'Please provide text to organize.' });
        return;
      }
      if (rawText.length > MAX_RAW_TEXT_CHARS) {
        res.status(413).json({ error: 'Text is too long. Maximum 24,000 characters.' });
        return;
      }

      const safeProvider: ProviderId = VALID_PROVIDERS.has(providerId) ? providerId : 'gemini';
      const safeStyle: DictationStyle = VALID_STYLES.has(style) ? style : 'clean';
      const safeLanguage: OutputLanguage = VALID_LANGUAGES.has(language) ? language : 'auto';
      const safeModel = sanitizeModel(safeProvider, model);
      const safeDict = sanitizeDictionary(dictionary);
      const safeCustomInstruction = sanitizeCustomInstruction(customInstruction);

      const organized = await organizeText(
        safeProvider,
        safeModel,
        rawText.trim(),
        safeStyle,
        safeLanguage,
        safeDict,
        safeCustomInstruction,
      );

      res.json({
        rawText: rawText.trim(),
        organizedText: organized.organizedText,
        companionText: organized.companionText || undefined,
        companionLanguage: organized.companionText ? organized.companionLanguage : undefined,
        detectedStyle: organized.detectedStyle,
        detectedLanguage: organized.detectedLanguage,
        transcriberUsed: safeProvider,
        organizerUsed: safeProvider,
        modelUsed: organized.modelUsed,
      });
    } catch (err) {
      const formatted = formatErrorMessage(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Frontend middleware (Vite in dev, static dist in production).
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KOW server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
