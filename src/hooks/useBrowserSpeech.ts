import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/**
 * Lightweight on-device/browser speech-to-text hook (zero API key required).
 * Ideal when a user pairs KOW with a text-only AI like Grok, DeepSeek, or local Ollama.
 */
export function useBrowserSpeech() {
  const [isListening, setIsListening] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const finalBufferRef = useRef('');
  const latestFullRef = useRef('');
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const resolveStopRef = useRef<((result: { text: string; durationSec: number }) => void) | null>(null);

  const supported = getSpeechRecognitionCtor() !== null;

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const start = useCallback(
    (locale: string) => {
      setError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError('Device Speech is not supported in this browser. Switch to AI Audio mode or use Chrome/Edge.');
        return false;
      }

      try {
        const recognition = new Ctor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = locale;

        finalBufferRef.current = '';
        latestFullRef.current = '';
        setLiveTranscript('');
        startedAtRef.current = Date.now();
        setDurationSec(0);

        recognition.onresult = (event) => {
          let interim = '';
          let finals = finalBufferRef.current;
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const chunk = res[0]?.transcript ?? '';
            if (res.isFinal) {
              finals = `${finals} ${chunk}`.trim();
            } else {
              interim = `${interim} ${chunk}`.trim();
            }
          }
          finalBufferRef.current = finals;
          const combined = `${finals} ${interim}`.trim();
          latestFullRef.current = combined;
          setLiveTranscript(combined);
        };

        recognition.onerror = (event) => {
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setError('Microphone permission denied. Allow mic access in browser settings.');
          } else if (event.error === 'no-speech') {
            setError('No speech detected. Speak closer to the microphone.');
          } else if (event.error !== 'aborted') {
            setError(`Speech recognition error: ${event.error}`);
          }
        };

        recognition.onend = () => {
          stopTimer();
          setIsListening(false);
          recognitionRef.current = null;
          const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
          const text = latestFullRef.current.trim();
          const resolver = resolveStopRef.current;
          resolveStopRef.current = null;
          if (resolver) {
            resolver({ text, durationSec: elapsed });
          }
        };

        recognition.start();
        recognitionRef.current = recognition;
        setIsListening(true);

        timerRef.current = window.setInterval(() => {
          setDurationSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
        }, 250);

        return true;
      } catch {
        stopTimer();
        setError('Could not start device speech recognition.');
        return false;
      }
    },
    [stopTimer],
  );

  const stop = useCallback((): Promise<{ text: string; durationSec: number }> => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      stopTimer();
      setIsListening(false);
      return Promise.resolve({ text: latestFullRef.current.trim(), durationSec });
    }
    return new Promise((resolve) => {
      resolveStopRef.current = resolve;
      try {
        recognition.stop();
      } catch {
        resolveStopRef.current = null;
        stopTimer();
        setIsListening(false);
        resolve({ text: latestFullRef.current.trim(), durationSec });
      }
    });
  }, [durationSec, stopTimer]);

  const cancel = useCallback(() => {
    resolveStopRef.current = null;
    latestFullRef.current = '';
    finalBufferRef.current = '';
    setLiveTranscript('');
    stopTimer();
    const recognition = recognitionRef.current;
    if (recognition) {
      try {
        recognition.abort();
      } catch {
        // Ignore abort error.
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, [stopTimer]);

  useEffect(() => {
    return () => {
      resolveStopRef.current = null;
      stopTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore unmount cleanup error.
        }
      }
    };
  }, [stopTimer]);

  return {
    supported,
    isListening,
    durationSec,
    liveTranscript,
    error,
    setError,
    start,
    stop,
    cancel,
  };
}
