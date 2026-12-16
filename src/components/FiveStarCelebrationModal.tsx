'use client';

import { useEffect } from 'react';
import { Sparkles, Star } from 'lucide-react';

interface FiveStarCelebrationModalProps {
  item: { name: string; pity: number; bannerLabel: string } | null;
  onClose: () => void;
}

export function FiveStarCelebrationModal({
  item,
  onClose
}: FiveStarCelebrationModalProps) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-[#04060f]/90 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      {/* Estrela cadente dourada de entrada */}
      <div className="nx-wish-meteor pointer-events-none fixed left-[-20%] top-[12%] h-1.5 w-[55vw] rounded-full bg-gradient-to-r from-transparent via-amber-200 to-white shadow-[0_0_28px_8px_rgba(251,191,36,0.85)]" />

      {/* Halo radial celestial giratório */}
      <div className="nx-wish-rays pointer-events-none fixed h-[520px] w-[520px] rounded-full opacity-55" />

      {/* Cartão central de Parabéns 5★ */}
      <div
        className="nx-wish-card-pop nx-keep-dark-text relative z-10 w-full max-w-md overflow-hidden rounded-3xl border-2 border-amber-300/80 bg-gradient-to-b from-[#2b1c07]/95 via-[#131018]/95 to-[#090b14]/98 p-7 text-center shadow-[0_0_70px_rgba(251,191,36,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/20 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          Conquista Dourada 5★
        </div>

        {/* 5 Estrelas acendendo em sequência */}
        <div className="my-3 flex items-center justify-center gap-1.5">
          {[0, 1, 2, 3, 4].map((idx) => (
            <Star
              key={idx}
              className="nx-wish-star h-6 w-6 fill-amber-300 text-amber-200 drop-shadow-[0_0_10px_rgba(251,191,36,0.85)]"
              style={{ animationDelay: `${0.18 + idx * 0.09}s` }}
            />
          ))}
        </div>

        <h2 className="font-display text-2xl font-extrabold tracking-wide text-white sm:text-3xl">
          Parabéns!
        </h2>
        <p className="mt-1 text-xs font-medium text-amber-100/90">
          Você conseguiu um novo 5★ em {item.bannerLabel}:
        </p>

        <div className="my-4 rounded-2xl border border-amber-300/50 bg-gradient-to-r from-amber-500/20 via-amber-300/25 to-amber-500/20 px-4 py-3.5 shadow-inner">
          <div className="font-display text-xl font-extrabold text-amber-200 drop-shadow">
            ✦ {item.name} ✦
          </div>
          <div className="mt-1 font-mono text-xs font-bold text-amber-100/85">
            Obtido no Pity {item.pity}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 py-3 text-xs font-extrabold uppercase tracking-wider text-slate-950 shadow-lg shadow-amber-500/35 transition hover:brightness-110"
        >
          <Sparkles className="h-4 w-4" />
          Celebrar &amp; Continuar
        </button>
      </div>
    </div>
  );
}
