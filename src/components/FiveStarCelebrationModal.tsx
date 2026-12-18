'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, Star } from 'lucide-react';
import { playChime } from '@/lib/sound';

export interface FiveStarCelebrationItem {
  name: string;
  pity?: number;
  bannerLabel: string;
  imageUrl?: string;
}

interface FiveStarCelebrationModalProps {
  item?: FiveStarCelebrationItem | null;
  items?: FiveStarCelebrationItem[];
  onClose: () => void;
}

export function FiveStarCelebrationModal({
  item,
  items,
  onClose
}: FiveStarCelebrationModalProps) {
  const list = items && items.length > 0 ? items : item ? [item] : [];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [list.length]);

  useEffect(() => {
    if (list.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if (idx < list.length - 1) {
          playChime('celebrate');
          setIdx((i) => i + 1);
        } else {
          onClose();
        }
      }
      if (e.key === 'ArrowLeft' && idx > 0) {
        setIdx((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [list.length, idx, onClose]);

  if (list.length === 0) return null;

  const current = list[Math.min(idx, list.length - 1)];
  const isMultiple = list.length > 1;
  const isLast = idx >= list.length - 1;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-[#04060f]/92 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      {/* Estrela cadente dourada de entrada */}
      <div
        key={`meteor-${idx}`}
        className="nx-wish-meteor pointer-events-none fixed left-[-20%] top-[12%] h-1.5 w-[55vw] rounded-full bg-gradient-to-r from-transparent via-amber-200 to-white shadow-[0_0_28px_8px_rgba(251,191,36,0.85)]"
      />

      {/* Halo radial celestial giratório */}
      <div className="nx-wish-rays pointer-events-none fixed h-[520px] w-[520px] rounded-full opacity-55" />

      {/* Cartão central estilo Gacha 5★ — 1 conquista por vez com imagem real + Próximo */}
      <div
        key={`card-${idx}`}
        className="nx-wish-card-pop nx-keep-dark-text relative z-10 w-full max-w-md overflow-hidden rounded-3xl border-2 border-amber-300/80 bg-gradient-to-b from-[#2b1c07]/95 via-[#131018]/96 to-[#090b14]/98 p-6 text-center shadow-[0_0_70px_rgba(251,191,36,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/20 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-200">
            <Sparkles className="h-3 w-3 text-amber-300" />
            {current.bannerLabel}
          </span>
          {isMultiple && (
            <span className="rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-200">
              {idx + 1} / {list.length}
            </span>
          )}
        </div>

        {/* Imagem real em destaque da conquista 5★ (Personagem ou Arma) */}
        <div className="relative mx-auto my-3 flex h-44 w-44 items-center justify-center overflow-hidden rounded-2xl border border-amber-300/50 bg-gradient-to-b from-amber-500/20 via-black/45 to-black/75 shadow-[0_0_38px_rgba(251,191,36,0.35)]">
          {current.imageUrl ? (
            <img
              src={current.imageUrl}
              alt={current.name}
              className="h-full w-full object-cover object-top drop-shadow-[0_8px_18px_rgba(0,0,0,0.85)]"
            />
          ) : (
            <Sparkles className="h-16 w-16 text-amber-300" />
          )}
        </div>

        {/* 5 Estrelas acendendo em sequência */}
        <div className="my-2 flex items-center justify-center gap-1.5">
          {[0, 1, 2, 3, 4].map((s) => (
            <Star
              key={s}
              className="nx-wish-star h-5 w-5 fill-amber-300 text-amber-200 drop-shadow-[0_0_10px_rgba(251,191,36,0.85)]"
              style={{ animationDelay: `${0.12 + s * 0.07}s` }}
            />
          ))}
        </div>

        <h2 className="font-display text-2xl font-extrabold tracking-wide text-amber-200 drop-shadow">
          ✦ {current.name} ✦
        </h2>
        <p className="mt-1 text-xs font-medium text-amber-100/85">
          {current.pity && current.pity > 0
            ? `Parabéns! Obtido no Pity ${current.pity}`
            : isMultiple
              ? `Parabéns pelas suas ${list.length} novas conquistas 5★!`
              : 'Parabéns pela sua nova conquista 5★!'}
        </p>

        {/* Controles de navegação Próximo / Anterior */}
        <div className="mt-5 flex items-center gap-2">
          {isMultiple && idx > 0 && (
            <button
              type="button"
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center justify-center gap-1 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 text-xs font-bold text-white transition hover:bg-white/15"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!isLast) {
                playChime('celebrate');
                setIdx((i) => i + 1);
              } else {
                onClose();
              }
            }}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 py-3 text-xs font-extrabold uppercase tracking-wider text-slate-950 shadow-lg shadow-amber-500/35 transition hover:brightness-110"
          >
            {isLast ? (
              <>
                <Sparkles className="h-4 w-4" />
                Concluir
              </>
            ) : (
              <>
                Próximo ({idx + 2}/{list.length})
                <ChevronRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
