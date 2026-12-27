import { useCallback, useEffect, useRef, useState } from 'react';

export interface RecordedAudio {
  base64: string;
  mimeType: string;
  durationSec: number;
}

function pickSupportedMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Ultra-lightweight microphone recorder hook.
 * Writes live volume to a mutable ref (levelRef) so the 60fps canvas wave
 * reads real mic amplitude with zero React re-renders during recording.
 * Releases MediaStream, AudioContext, timers, and RAF immediately on stop.
 */
export function useAudioRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const levelRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const resolveStopRef = useRef<((audio: RecordedAudio | null) => void) | null>(null);

  const releaseResources = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    levelRef.current = 0;
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      startedAtRef.current = Date.now();
      setDurationSec(0);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        const finalDuration = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];
        releaseResources();
        setIsRecording(false);
        recorderRef.current = null;

        const resolver = resolveStopRef.current;
        resolveStopRef.current = null;

        if (!resolver) return;
        if (blob.size < 600) {
          resolver(null);
          return;
        }
        try {
          const base64 = await blobToBase64(blob);
          resolver({ base64, mimeType: finalMime, durationSec: finalDuration });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not process audio recording.');
          resolver(null);
        }
      };

      // Zero-rerender audio sampler: updates levelRef directly at display cadence.
      try {
        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioContextCtor) {
          const ctx = new AudioContextCtor();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.72;
          source.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            analyser.getByteFrequencyData(data);
            let sum = 0;
            const voiceBins = Math.min(data.length, 32);
            for (let i = 1; i < voiceBins; i++) sum += data[i];
            const avg = sum / Math.max(1, voiceBins - 1) / 255;
            levelRef.current = Math.min(1, avg * 2.6);
            rafRef.current = window.requestAnimationFrame(tick);
          };
          rafRef.current = window.requestAnimationFrame(tick);
        }
      } catch {
        // Recording still works without visualization.
      }

      recorder.start(250);
      recorderRef.current = recorder;
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setDurationSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }, 250);
    } catch (err) {
      releaseResources();
      setIsRecording(false);
      if (
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
      ) {
        setError('Microphone permission denied.');
      } else {
        setError('Could not access microphone.');
      }
    }
  }, [releaseResources]);

  const stop = useCallback((): Promise<RecordedAudio | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      releaseResources();
      setIsRecording(false);
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      const safetyTimer = window.setTimeout(() => {
        if (resolveStopRef.current === wrappedResolve) {
          resolveStopRef.current = null;
          releaseResources();
          setIsRecording(false);
          recorderRef.current = null;
          resolve(null);
        }
      }, 2000);
      const wrappedResolve = (audio: RecordedAudio | null) => {
        window.clearTimeout(safetyTimer);
        resolve(audio);
      };
      resolveStopRef.current = wrappedResolve;
      try {
        recorder.stop();
      } catch {
        window.clearTimeout(safetyTimer);
        resolveStopRef.current = null;
        releaseResources();
        setIsRecording(false);
        recorderRef.current = null;
        resolve(null);
      }
    });
  }, [releaseResources]);

  const cancel = useCallback(() => {
    resolveStopRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      releaseResources();
      setIsRecording(false);
    }
  }, [releaseResources]);

  useEffect(() => {
    return () => {
      resolveStopRef.current = null;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      releaseResources();
    };
  }, [releaseResources]);

  return {
    isRecording,
    durationSec,
    levelRef,
    error,
    setError,
    start,
    stop,
    cancel,
  };
}
