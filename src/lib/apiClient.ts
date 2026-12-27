import type {
  DictationStyle,
  OutputLanguage,
  ProviderId,
  ProviderInfo,
  TranscribeAndOrganizeResult,
} from '../types';
import { invokeRust, isTauriDesktop } from './tauriBridge';

/**
 * Unified transport layer.
 * - Inside the compiled Rust/Tauri Windows .exe: calls native Rust commands directly (no Node server).
 * - Inside the web preview: calls local Express proxy routes (/api/*).
 */

async function readJsonOrError<T>(response: Response): Promise<T> {
  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response fallback handled below.
  }
  if (!response.ok) {
    const message =
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error
        : `Request failed with status ${response.status}.`;
    throw new Error(message);
  }
  return payload as T;
}

const REQUEST_TIMEOUT_MS = 35000;

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out. Try again or switch to a faster AI model in Settings.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchProviders(): Promise<ProviderInfo[]> {
  if (isTauriDesktop()) {
    return invokeRust<ProviderInfo[]>('get_providers');
  }
  const response = await fetchWithTimeout('/api/providers', {}, 12000);
  const data = await readJsonOrError<{ providers: ProviderInfo[] }>(response);
  return Array.isArray(data.providers) ? data.providers : [];
}

export async function submitAudioDictation(params: {
  audioBase64: string;
  mimeType: string;
  providerId: ProviderId;
  model: string;
  style: DictationStyle;
  language: OutputLanguage;
  dictionary: string[];
  customInstruction?: string;
}): Promise<TranscribeAndOrganizeResult> {
  if (isTauriDesktop()) {
    return invokeRust<TranscribeAndOrganizeResult>('dictate_audio', { req: params });
  }
  const response = await fetchWithTimeout('/api/dictate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return readJsonOrError<TranscribeAndOrganizeResult>(response);
}

export async function submitTextOrganization(params: {
  rawText: string;
  providerId: ProviderId;
  model: string;
  style: DictationStyle;
  language: OutputLanguage;
  dictionary: string[];
  customInstruction?: string;
}): Promise<TranscribeAndOrganizeResult> {
  if (isTauriDesktop()) {
    return invokeRust<TranscribeAndOrganizeResult>('organize_text', { req: params });
  }
  const response = await fetchWithTimeout('/api/organize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return readJsonOrError<TranscribeAndOrganizeResult>(response);
}
