import { useEffect, useRef } from 'react';

interface AudioMeterProps {
  stream: MediaStream | null;
  active: boolean;
  barCount?: number;
  className?: string;
}

export function AudioMeter({ stream, active, barCount = 16, className = '' }: AudioMeterProps) {
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active || !stream) {
      barRefs.current.forEach((bar) => {
        if (bar) {
          bar.style.transform = 'scaleY(0.16)';
          bar.style.opacity = '0.35';
        }
      });
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const audioCtx = new AudioCtx();
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.72;

    const source = audioCtx.createMediaStreamSource(stream);
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const render = () => {
      analyser.getByteFrequencyData(dataArray);
      const step = Math.max(1, Math.floor(dataArray.length / barCount));

      for (let i = 0; i < barCount; i++) {
        const bar = barRefs.current[i];
        if (!bar) continue;
        const idx = Math.min(dataArray.length - 1, i * step);
        const norm = dataArray[idx] / 255;
        const scale = Math.max(0.16, Math.min(1, norm * 1.15));
        bar.style.transform = `scaleY(${scale.toFixed(3)})`;
        bar.style.opacity = (0.4 + scale * 0.6).toFixed(2);
      }

      rafRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      source.disconnect();
      analyser.disconnect();
      audioCtx.close().catch(() => {});
    };
  }, [stream, active, barCount]);

  return (
    <div
      className={`flex items-center gap-[3px] h-7 ${className}`}
      aria-label={active ? 'Mức âm lượng micro đang thu' : 'Micro đang chờ'}
    >
      {Array.from({ length: barCount }).map((_, idx) => (
        <div
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          className={`w-[3px] h-full rounded-full origin-center transition-colors duration-150 ${
            active ? 'bg-[#1D4ED8]' : 'bg-slate-300'
          }`}
          style={{ transform: 'scaleY(0.16)', opacity: 0.35 }}
        />
      ))}
    </div>
  );
}
