const DEFAULT_SERVER_URL = 'https://ais-pre-boytew7zzj3f6gur6loxnl-942674730117.asia-east1.run.app';
const LANG_LABELS = {
  auto: 'Auto',
  bn: 'বাংলা',
  en: 'English',
  banglish: 'Banglish',
};

const state = {
  serverUrl: DEFAULT_SERVER_URL,
  style: 'clean',
  language: 'auto',
  companionText: '',
  companionLanguage: null,
  detectedLanguage: null,
  isRecording: false,
  isProcessing: false,
};

let mediaRecorder = null;
let mediaStream = null;
let audioChunks = [];
let timerInterval = null;
let startedAt = 0;

const $ = (id) => document.getElementById(id);

const els = {
  openTabBtn: $('open-tab-btn'),
  settingsBtn: $('settings-btn'),
  settingsPanel: $('settings-panel'),
  serverUrlInput: $('server-url-input'),
  saveUrlBtn: $('save-url-btn'),
  recordBtn: $('record-btn'),
  recordDot: $('record-dot'),
  recordLabel: $('record-label'),
  timer: $('timer'),
  cancelBtn: $('cancel-btn'),
  errorBox: $('error-box'),
  primaryTitle: $('primary-title'),
  insertBtn: $('insert-btn'),
  copyMainBtn: $('copy-main-btn'),
  organizedText: $('organized-text'),
  companionCard: $('companion-card'),
  companionTitle: $('companion-title'),
  copyBothBtn: $('copy-both-btn'),
  copyCompanionBtn: $('copy-companion-btn'),
  companionText: $('companion-text'),
  copyRawBtn: $('copy-raw-btn'),
  organizeBtn: $('organize-btn'),
  rawText: $('raw-text'),
};

function sanitizeServerUrl(raw) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_SERVER_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    }
  } catch {
    // Fall back below.
  }
  return null;
}

function showError(message) {
  if (!message) {
    els.errorBox.textContent = '';
    els.errorBox.classList.add('hidden');
    return;
  }
  els.errorBox.textContent = message;
  els.errorBox.classList.remove('hidden');
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function flashButton(btn, tempText, restoreText) {
  btn.textContent = tempText;
  window.setTimeout(() => {
    btn.textContent = restoreText;
  }, 1400);
}

function updateActionStates() {
  const hasMain = els.organizedText.value.trim().length > 0;
  const hasRaw = els.rawText.value.trim().length > 0;
  const hasCompanion = state.companionText.trim().length > 0;

  els.copyMainBtn.disabled = !hasMain;
  els.insertBtn.classList.toggle('hidden', !hasMain);
  els.copyRawBtn.disabled = !hasRaw;
  els.organizeBtn.disabled = state.isProcessing || !hasRaw;

  const primaryLangId = state.detectedLanguage || state.language;
  const primaryLabel = primaryLangId !== 'auto' ? LANG_LABELS[primaryLangId] : null;
  els.primaryTitle.textContent = hasCompanion && primaryLabel ? primaryLabel : 'Organized Output';
  els.copyMainBtn.textContent = hasCompanion && primaryLabel ? `Copy ${primaryLabel}` : 'Copy';

  els.companionCard.classList.toggle('hidden', !hasCompanion);
  if (hasCompanion) {
    const compLabel =
      state.companionLanguage && state.companionLanguage !== 'auto'
        ? LANG_LABELS[state.companionLanguage] || state.companionLanguage
        : 'Original';
    els.companionTitle.textContent = compLabel;
    els.copyCompanionBtn.textContent = `Copy ${compLabel}`;
  }
}

function applyResult(data) {
  if (typeof data.rawText === 'string') {
    els.rawText.value = data.rawText;
  }
  els.organizedText.value = data.organizedText || '';
  state.companionText = (data.companionText || '').trim();
  state.companionLanguage = state.companionText ? (data.companionLanguage || null) : null;
  state.detectedLanguage = data.detectedLanguage || null;
  els.companionText.value = state.companionText;
  updateActionStates();
}

function syncSelectors() {
  document.querySelectorAll('.mode-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.style === state.style);
  });
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === state.language);
  });
}

function savePrefs() {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.set({
      kowServerUrl: state.serverUrl,
      kowStyle: state.style,
      kowLanguage: state.language,
    });
  }
}

function loadPrefs() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    els.serverUrlInput.value = state.serverUrl;
    return;
  }
  chrome.storage.local.get(['kowServerUrl', 'kowStyle', 'kowLanguage'], (res) => {
    if (res.kowServerUrl) state.serverUrl = res.kowServerUrl;
    if (res.kowStyle) state.style = res.kowStyle;
    if (res.kowLanguage) state.language = res.kowLanguage;
    els.serverUrlInput.value = state.serverUrl;
    syncSelectors();
    updateActionStates();
  });
}

function setRecordingUi(recording) {
  state.isRecording = recording;
  els.recordDot.classList.toggle('hidden', !recording);
  els.timer.classList.toggle('hidden', !recording);
  els.cancelBtn.classList.toggle('hidden', !recording);
  els.recordLabel.textContent = recording ? 'Finish' : 'Start Dictating';
}

function setProcessingUi(processing) {
  state.isProcessing = processing;
  els.recordBtn.disabled = processing;
  els.recordLabel.textContent = processing ? 'Organizing...' : state.isRecording ? 'Finish' : 'Start Dictating';
  updateActionStates();
}

function stopTracks() {
  if (timerInterval !== null) {
    window.clearInterval(timerInterval);
    timerInterval = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio data.'));
    reader.readAsDataURL(blob);
  });
}

async function postJson(endpoint, body) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35000);
  try {
    const res = await fetch(`${state.serverUrl}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (HTTP ${res.status}).`);
    }
    return data;
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Request timed out. Check your KOW server URL and try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function sendAudio(blob, mimeType) {
  setProcessingUi(true);
  showError('');
  try {
    const audioBase64 = await blobToBase64(blob);
    const data = await postJson('/api/dictate', {
      audioBase64,
      mimeType,
      providerId: 'gemini',
      model: 'gemini-3.5-flash-lite',
      style: state.style,
      language: state.language,
      dictionary: [],
      customInstruction: '',
    });
    applyResult(data);
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Failed to process recording.');
  } finally {
    setProcessingUi(false);
  }
}

async function organizeRaw() {
  const rawText = els.rawText.value.trim();
  if (!rawText || state.isProcessing) return;
  setProcessingUi(true);
  showError('');
  try {
    const data = await postJson('/api/organize', {
      rawText,
      providerId: 'gemini',
      model: 'gemini-3.5-flash-lite',
      style: state.style,
      language: state.language,
      dictionary: [],
      customInstruction: '',
    });
    applyResult(data);
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Failed to organize text.');
  } finally {
    setProcessingUi(false);
  }
}

async function startRecording() {
  showError('');
  if (!navigator.mediaDevices?.getUserMedia) {
    showError('Microphone access is unavailable here. Click the pop-out icon in the top right.');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaStream = stream;
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 });
    audioChunks = [];
    startedAt = Date.now();
    els.timer.textContent = '00:00';

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) audioChunks.push(ev.data);
    };

    recorder.start(250);
    mediaRecorder = recorder;
    setRecordingUi(true);

    timerInterval = window.setInterval(() => {
      els.timer.textContent = formatDuration((Date.now() - startedAt) / 1000);
    }, 250);
  } catch (err) {
    stopTracks();
    setRecordingUi(false);
    const msg =
      err && err.name === 'NotAllowedError'
        ? 'Microphone blocked in popup. Click the top-right pop-out icon to grant mic permission once.'
        : 'Could not start microphone.';
    showError(msg);
  }
}

function finishRecording() {
  if (!mediaRecorder || mediaRecorder.state === 'inactive') {
    stopTracks();
    setRecordingUi(false);
    return;
  }
  const recorder = mediaRecorder;
  recorder.onstop = () => {
    const mime = recorder.mimeType || 'audio/webm';
    const blob = new Blob(audioChunks, { type: mime });
    audioChunks = [];
    mediaRecorder = null;
    stopTracks();
    setRecordingUi(false);
    if (blob.size < 600) {
      showError('Recording was too short. Try again.');
      return;
    }
    sendAudio(blob, mime);
  };
  recorder.stop();
}

function cancelRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.onstop = () => {
      audioChunks = [];
      mediaRecorder = null;
      stopTracks();
      setRecordingUi(false);
    };
    mediaRecorder.stop();
  } else {
    stopTracks();
    setRecordingUi(false);
  }
}

async function copyText(text, btn) {
  if (!text.trim()) return;
  const original = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    flashButton(btn, 'Copied', original);
  } catch {
    showError('Could not copy to clipboard.');
  }
}

async function insertIntoActiveTab() {
  const text = els.organizedText.value.trim();
  if (!text || typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [text],
      func: (value) => {
        const active = document.activeElement;
        if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) {
          const start = active.selectionStart ?? active.value.length;
          const end = active.selectionEnd ?? active.value.length;
          active.value = active.value.slice(0, start) + value + active.value.slice(end);
          active.selectionStart = active.selectionEnd = start + value.length;
          active.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        if (active && active.isContentEditable) {
          document.execCommand('insertText', false, value);
        }
      },
    });
    flashButton(els.insertBtn, 'Inserted', 'Insert');
  } catch {
    showError('Cannot insert into this browser page. Use Copy instead.');
  }
}

// Event bindings
els.openTabBtn.addEventListener('click', () => {
  if (typeof chrome !== 'undefined' && chrome.tabs && chrome.runtime) {
    chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') });
  }
});

els.settingsBtn.addEventListener('click', () => {
  els.settingsPanel.classList.toggle('hidden');
});

els.saveUrlBtn.addEventListener('click', () => {
  const clean = sanitizeServerUrl(els.serverUrlInput.value);
  if (!clean) {
    showError('Enter a valid http:// or https:// server URL.');
    return;
  }
  state.serverUrl = clean;
  els.serverUrlInput.value = clean;
  savePrefs();
  showError('');
  els.settingsPanel.classList.add('hidden');
});

els.recordBtn.addEventListener('click', () => {
  if (state.isProcessing) return;
  if (state.isRecording) {
    finishRecording();
  } else {
    startRecording();
  }
});

els.cancelBtn.addEventListener('click', cancelRecording);
els.organizeBtn.addEventListener('click', organizeRaw);
els.insertBtn.addEventListener('click', insertIntoActiveTab);

els.copyMainBtn.addEventListener('click', () => copyText(els.organizedText.value, els.copyMainBtn));
els.copyCompanionBtn.addEventListener('click', () => copyText(els.companionText.value, els.copyCompanionBtn));
els.copyBothBtn.addEventListener('click', () => {
  const combined = [els.organizedText.value.trim(), els.companionText.value.trim()].filter(Boolean).join('\n\n');
  copyText(combined, els.copyBothBtn);
});
els.copyRawBtn.addEventListener('click', () => copyText(els.rawText.value, els.copyRawBtn));

els.organizedText.addEventListener('input', updateActionStates);
els.companionText.addEventListener('input', () => {
  state.companionText = els.companionText.value;
});
els.rawText.addEventListener('input', updateActionStates);

document.querySelectorAll('.mode-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.style = btn.dataset.style;
    syncSelectors();
    savePrefs();
  });
});

document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.language = btn.dataset.lang;
    syncSelectors();
    savePrefs();
    updateActionStates();
  });
});

loadPrefs();
updateActionStates();
