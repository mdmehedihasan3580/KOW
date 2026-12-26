import { useEffect, useRef, type RefObject } from 'react';

interface VoiceWaveProps {
  /** Mutable ref containing normalized mic volume in [0, 1] for zero-rerender 60fps animation. */
  levelRef: RefObject<number>;
  /** True when using browser SpeechRecognition (no raw amplitude available). */
  gentleFallback?: boolean;
}

/**
 * Minimal, zero-idle-cost tapered voice wave.
 * Full-width crisp line that swells smoothly with voice in the center
 * and tapers down cleanly to a flat straight line at both edges.
 */
export function VoiceWave({ levelRef, gentleFallback = false }: VoiceWaveProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let smoothed = 0.08;
    let phase = 0;
    let width = 0;
    let height = 0;
    let primaryColor = '#275BFF';

    const readThemeColor = () => {
      const value = getComputedStyle(document.documentElement)
        .getPropertyValue('--kow-primary')
        .trim();
      if (value) primaryColor = value;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      readThemeColor();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Smooth bell envelope: 1.0 in center, exact 0 near both ends.
    const taperEnvelope = (u: number): number => {
      const s = Math.sin(u * Math.PI);
      return Math.pow(Math.max(0, s), 2.5);
    };

    const drawRibbon = (
      amplitude: number,
      frequency: number,
      phaseShift: number,
      lineWidth: number,
      alpha: number,
    ) => {
      const midY = height / 2;
      const steps = Math.max(96, Math.min(192, Math.round(width / 4)));

      ctx.save();
      ctx.beginPath();
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(0.08, primaryColor);
      grad.addColorStop(0.92, primaryColor);
      grad.addColorStop(1, 'transparent');
      ctx.strokeStyle = grad;
      ctx.globalAlpha = alpha;

      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * width;
        const env = taperEnvelope(u);
        const carrier =
          Math.sin(u * Math.PI * 2 * frequency - phaseShift) * 0.72 +
          Math.sin(u * Math.PI * 2 * (frequency * 1.85) - phaseShift * 1.35) * 0.28;
        const y = midY + carrier * amplitude * env;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.stroke();
      ctx.restore();
    };

    const renderFrame = (time: number) => {
      ctx.clearRect(0, 0, width, height);

      const rawTarget = gentleFallback
        ? 0.24 +
          0.16 * Math.sin(time * 0.0028) +
          0.11 * Math.sin(time * 0.0061 + 1.4)
        : Math.max(0.06, Math.min(1, (levelRef.current ?? 0) * 1.35));

      const lerpRate = rawTarget > smoothed ? 0.22 : 0.085;
      smoothed += (rawTarget - smoothed) * lerpRate;

      const maxAmp = height * 0.42;
      const baseAmp = prefersReduced ? 3 : Math.max(3, maxAmp * smoothed);

      drawRibbon(baseAmp * 0.55, 2.2, phase * 0.72 + 1.4, 1.25, 0.22);
      drawRibbon(baseAmp * 0.78, 3.0, phase * 1.05 + 0.65, 1.4, 0.42);
      drawRibbon(baseAmp, 2.6, phase, 2.25, 1.0);

      // Subtle flat baseline running edge to edge
      ctx.save();
      const baseGrad = ctx.createLinearGradient(0, 0, width, 0);
      baseGrad.addColorStop(0, 'transparent');
      baseGrad.addColorStop(0.12, primaryColor);
      baseGrad.addColorStop(0.88, primaryColor);
      baseGrad.addColorStop(1, 'transparent');
      ctx.strokeStyle = baseGrad;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
      ctx.restore();

      if (!prefersReduced) {
        phase += 0.075 + smoothed * 0.06;
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [gentleFallback, levelRef]);

  return (
    <div className="w-full h-24 flex items-center justify-center" aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
