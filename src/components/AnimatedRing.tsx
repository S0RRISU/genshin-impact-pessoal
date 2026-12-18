'use client';

import { useEffect, useRef, useState } from 'react';

interface AnimatedRingProps {
  /** Valor alvo em porcentagem (0..100) */
  percent: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  trackColor?: string;
  /** Conteúdo central opcional (se omitido, mostra o número animado "XX%") */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Anel circular radial que anima suavemente de 0% → valor alvo APENAS na 1ª vez que entra na tela
 * (IntersectionObserver once: true), dando sensação de site vivo sem repetir animações ao rolar de volta.
 */
export function AnimatedRing({
  percent,
  size = 48,
  strokeWidth = 3.2,
  color,
  trackColor = 'rgba(148, 163, 184, 0.24)',
  children,
  className = ''
}: AnimatedRingProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const animatedOnceRef = useRef(false);
  const target = Math.max(0, Math.min(100, percent));
  const [displayPct, setDisplayPct] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const runCountUp = () => {
      if (animatedOnceRef.current) {
        setDisplayPct(target);
        return;
      }
      animatedOnceRef.current = true;
      const start = performance.now();
      const duration = 950;
      let raf = 0;

      const step = (now: number) => {
        const t = Math.max(0, Math.min(1, (now - start) / duration));
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplayPct(eased * target);
        if (t < 1) {
          raf = window.requestAnimationFrame(step);
        } else {
          setDisplayPct(target);
        }
      };

      raf = window.requestAnimationFrame(step);
      return () => window.cancelAnimationFrame(raf);
    };

    if (animatedOnceRef.current) {
      setDisplayPct(target);
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      return runCountUp();
    }

    let cleanupAnim: (() => void) | undefined;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          obs.disconnect();
          cleanupAnim = runCountUp();
        }
      },
      { threshold: 0.15 }
    );
    obs.observe(el);

    return () => {
      obs.disconnect();
      cleanupAnim?.();
    };
  }, [target]);

  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - displayPct / 100);

  return (
    <div
      ref={ref}
      className={`relative flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference.toFixed(1)}
          strokeDashoffset={offset.toFixed(1)}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {children ?? (
          <span className="font-mono text-[10px] font-extrabold text-white">
            {Math.round(displayPct)}%
          </span>
        )}
      </div>
    </div>
  );
}
