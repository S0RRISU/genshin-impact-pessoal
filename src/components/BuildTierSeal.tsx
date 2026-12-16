'use client';

import { Crown, Shield, Sparkles, Star } from 'lucide-react';
import type { BuildTier } from '@/lib/cv';

interface BuildTierSealProps {
  tier: BuildTier | 'SS';
  score?: number;
  size?: 'sm' | 'md' | 'lg';
  showIdealLabel?: boolean;
}

const SEAL_META: Record<
  string,
  {
    code: string;
    label: string;
    ringClass: string;
    bgStyle: string;
    textColor: string;
    glow: string;
    animated?: boolean;
  }
> = {
  SS: {
    code: 'SS',
    label: 'IDEAL',
    ringClass: 'nx-seal-ss',
    bgStyle:
      'linear-gradient(135deg, #3b2606 0%, #6b4509 35%, #2a1a05 100%)',
    textColor: '#fef08a',
    glow: '0 0 18px rgba(251, 191, 36, 0.55)',
    animated: true
  },
  'S+': {
    code: 'SS',
    label: 'IDEAL',
    ringClass: 'nx-seal-ss',
    bgStyle:
      'linear-gradient(135deg, #3b2606 0%, #6b4509 35%, #2a1a05 100%)',
    textColor: '#fef08a',
    glow: '0 0 18px rgba(251, 191, 36, 0.55)',
    animated: true
  },
  S: {
    code: 'S',
    label: 'META',
    ringClass: 'nx-seal-s',
    bgStyle:
      'linear-gradient(135deg, #2e1d08 0%, #4d300b 50%, #1d1205 100%)',
    textColor: '#fcd34d',
    glow: '0 0 12px rgba(245, 158, 11, 0.35)'
  },
  'A+': {
    code: 'A+',
    label: 'FORTE',
    ringClass: 'nx-seal-aplus',
    bgStyle:
      'linear-gradient(135deg, #23123b 0%, #3b1d66 50%, #160b26 100%)',
    textColor: '#e9d5ff',
    glow: '0 0 10px rgba(168, 85, 247, 0.35)'
  },
  A: {
    code: 'A',
    label: 'BOM',
    ringClass: 'nx-seal-a',
    bgStyle:
      'linear-gradient(135deg, #092c22 0%, #114c3b 50%, #071e18 100%)',
    textColor: '#a7f3d0',
    glow: '0 0 8px rgba(52, 211, 153, 0.28)'
  },
  B: {
    code: 'B',
    label: 'EVOLUINDO',
    ringClass: 'nx-seal-b',
    bgStyle:
      'linear-gradient(135deg, #2d180d 0%, #4a2614 50%, #1c0f08 100%)',
    textColor: '#fdba74',
    glow: 'none'
  },
  C: {
    code: 'C',
    label: 'INICIAL',
    ringClass: 'nx-seal-c',
    bgStyle:
      'linear-gradient(135deg, #171e2b 0%, #242f42 50%, #10151f 100%)',
    textColor: '#cbd5e1',
    glow: 'none'
  }
};

export function BuildTierSeal({
  tier,
  score,
  size = 'md',
  showIdealLabel = true
}: BuildTierSealProps) {
  const meta = SEAL_META[tier] || SEAL_META.C;
  const isSS = meta.code === 'SS';

  const padClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : size === 'lg'
        ? 'px-3.5 py-1.5 text-xs gap-1.5'
        : 'px-2.5 py-1 text-[11px] gap-1.5';

  return (
    <span
      className={`nx-keep-dark-text relative inline-flex items-center rounded-lg font-mono font-extrabold tracking-wide ${meta.ringClass} ${padClass}`}
      style={{
        background: meta.bgStyle,
        color: meta.textColor,
        boxShadow: meta.glow
      }}
    >
      {isSS ? (
        <Crown className="h-3.5 w-3.5 shrink-0 fill-amber-300 text-amber-200" />
      ) : meta.code === 'S' ? (
        <Sparkles className="h-3 w-3 shrink-0 text-amber-300" />
      ) : meta.code === 'A+' || meta.code === 'A' ? (
        <Star className="h-3 w-3 shrink-0 fill-current" />
      ) : (
        <Shield className="h-3 w-3 shrink-0" />
      )}
      <span>{meta.code}</span>
      {showIdealLabel && (
        <span className="border-l border-white/25 pl-1.5 font-sans text-[9px] font-bold uppercase tracking-wider opacity-95">
          {meta.label}
        </span>
      )}
      {typeof score === 'number' && score > 0 && (
        <span className="opacity-85">· {score}%</span>
      )}
    </span>
  );
}
