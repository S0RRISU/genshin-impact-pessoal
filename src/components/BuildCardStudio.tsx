'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Download,
  Expand,
  Flame,
  Heart,
  ImagePlus,
  Lock,
  Shield,
  Sparkles,
  Swords,
  TrendingUp,
  Zap
} from 'lucide-react';
import { BuildTierSeal } from '@/components/BuildTierSeal';
import { ElementIcon } from '@/components/ElementIcon';
import { RadarChart } from '@/components/RadarChart';
import { ELEMENT_THEME, enkaAsset } from '@/lib/assets';
import charactersStore from '@/lib/enka-store/characters.json';
import {
  mapSubstatLabelToKey,
  type BuildEvaluation
} from '@/lib/cv';
import type { CharacterBuild, ElementType, ThemeConfig } from '@/types/nexus';

interface EnkaCharIconMeta {
  Consts?: string[];
  SkillOrder?: number[];
  Skills?: Record<string, string>;
}

const ENKA_CHAR_ICONS = charactersStore as unknown as Record<string, EnkaCharIconMeta>;

/** Estima quantas rolagens (1..6) um substat recebeu (para exibir roll dots estilo Akasha) */
function estimateRollCount(label: string, value: number, isPercent?: boolean): number {
  const k = label.toLowerCase();
  const avg =
    k.includes('taxa') || k.includes('crit rate')
      ? 3.3
      : k.includes('dano cr') || k.includes('crit dmg')
        ? 6.6
        : k.includes('recarga') || k.includes('energy') || k.includes('charge')
          ? 5.5
          : k.includes('prof') || k.includes('mastery')
            ? 19.8
            : k.includes('def')
              ? isPercent || k.includes('%') ? 6.2 : 19.7
              : k.includes('vida') || k.includes('hp')
                ? isPercent || k.includes('%') ? 4.95 : 254
                : isPercent || k.includes('%') ? 4.95 : 16.5;
  return Math.max(1, Math.min(6, Math.round(value / avg)));
}

interface BuildCardStudioProps {
  character: CharacterBuild;
  nickname?: string;
  uid?: string;
  evaluation: BuildEvaluation;
  customPhoto?: ThemeConfig['customPhotos'][string];
  rankBadge?: {
    position: number;
    total: number;
    focusLabel: string;
  };
  onZoom?: () => void;
  onOpenThemeStudio?: () => void;
  onNavigateRankings?: () => void;
  /** 'akasha' = padrão da aba Personagens; 'enka' = estilo Enka.Network 3 colunas + Radar para a aba Builds */
  variant?: 'akasha' | 'enka';
}

const ELEMENT_BACKDROP: Record<
  ElementType,
  { bg: string; border: string; accent: string; c1: string; c2: string }
> = {
  Pyro: {
    bg: 'radial-gradient(ellipse at 24% 48%, rgba(239, 90, 40, 0.42), transparent 56%), radial-gradient(ellipse at 82% 22%, rgba(185, 28, 28, 0.35), transparent 58%), linear-gradient(135deg, #3c100d 0%, #260a0a 48%, #150709 100%)',
    border: 'rgba(249, 115, 22, 0.42)',
    accent: '#fb923c',
    c1: '#3c100d',
    c2: '#150709'
  },
  Hydro: {
    bg: 'radial-gradient(ellipse at 24% 48%, rgba(56, 189, 248, 0.38), transparent 56%), radial-gradient(ellipse at 82% 22%, rgba(37, 99, 235, 0.35), transparent 58%), linear-gradient(135deg, #0b2646 0%, #091a34 48%, #060e1f 100%)',
    border: 'rgba(56, 189, 248, 0.42)',
    accent: '#38bdf8',
    c1: '#0b2646',
    c2: '#060e1f'
  },
  Electro: {
    bg: 'radial-gradient(ellipse at 24% 48%, rgba(168, 85, 247, 0.38), transparent 56%), radial-gradient(ellipse at 82% 22%, rgba(126, 34, 206, 0.34), transparent 58%), linear-gradient(135deg, #271042 0%, #190b2e 48%, #0d071a 100%)',
    border: 'rgba(192, 132, 252, 0.42)',
    accent: '#c084fc',
    c1: '#271042',
    c2: '#0d071a'
  },
  Cryo: {
    bg: 'radial-gradient(ellipse at 24% 48%, rgba(125, 211, 252, 0.36), transparent 56%), radial-gradient(ellipse at 82% 22%, rgba(14, 165, 233, 0.28), transparent 58%), linear-gradient(135deg, #0e2d40 0%, #0a1e2e 48%, #06111c 100%)',
    border: 'rgba(125, 211, 252, 0.42)',
    accent: '#7dd3fc',
    c1: '#0e2d40',
    c2: '#06111c'
  },
  Anemo: {
    bg: 'radial-gradient(ellipse at 24% 48%, rgba(52, 211, 153, 0.35), transparent 56%), radial-gradient(ellipse at 82% 22%, rgba(13, 148, 136, 0.32), transparent 58%), linear-gradient(135deg, #0c312b 0%, #08201e 48%, #051314 100%)',
    border: 'rgba(110, 231, 183, 0.4)',
    accent: '#6ee7b7',
    c1: '#0c312b',
    c2: '#051314'
  },
  Geo: {
    bg: 'radial-gradient(ellipse at 24% 48%, rgba(245, 158, 11, 0.36), transparent 56%), radial-gradient(ellipse at 82% 22%, rgba(180, 83, 9, 0.32), transparent 58%), linear-gradient(135deg, #36240c 0%, #221709 48%, #110c07 100%)',
    border: 'rgba(251, 191, 36, 0.45)',
    accent: '#fbbf24',
    c1: '#36240c',
    c2: '#110c07'
  },
  Dendro: {
    bg: 'radial-gradient(ellipse at 24% 48%, rgba(132, 204, 22, 0.34), transparent 56%), radial-gradient(ellipse at 82% 22%, rgba(22, 163, 74, 0.3), transparent 58%), linear-gradient(135deg, #16300f 0%, #0e200c 48%, #071207 100%)',
    border: 'rgba(163, 230, 53, 0.4)',
    accent: '#a3e635',
    c1: '#16300f',
    c2: '#071207'
  }
};

interface TooltipInfo {
  title: string;
  subtitle?: string;
  lines: string[];
  accent?: string;
}

const clientLoreCache = new Map<
  string,
  { constellations: Array<{ name: string; desc: string }>; talents: Array<{ name: string; desc: string }> }
>();

export function BuildCardStudio({
  character,
  nickname,
  uid,
  evaluation,
  customPhoto,
  rankBadge,
  onZoom,
  onOpenThemeStudio,
  onNavigateRankings,
  variant = 'akasha'
}: BuildCardStudioProps) {
  const [tooltip, setTooltip] = useState<TooltipInfo | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [pinnedTip, setPinnedTip] = useState<TooltipInfo | null>(null);
  const [exporting, setExporting] = useState(false);

  const showTipAt = (
    e: React.MouseEvent<HTMLElement>,
    info: TooltipInfo
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltipPos({ x: rect.left + rect.width / 2, y: rect.top });
    setTooltip(info);
  };
  const [liveLore, setLiveLore] = useState<{
    constellations: Array<{ name: string; desc: string }>;
    talents: Array<{ name: string; desc: string }>;
  } | null>(() => clientLoreCache.get(character.name.toLowerCase()) || null);

  useEffect(() => {
    const key = character.name.toLowerCase();
    if (clientLoreCache.has(key)) {
      setLiveLore(clientLoreCache.get(key) || null);
      return;
    }
    let active = true;
    fetch(`/api/char-lore?name=${encodeURIComponent(character.name)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        clientLoreCache.set(key, data);
        setLiveLore(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [character.name]);

  const elTheme = ELEMENT_THEME[character.element];
  const backdrop = ELEMENT_BACKDROP[character.element];

  const heroImageUrl = customPhoto?.url || character.splashUrl;
  const heroZoom = customPhoto?.zoom ?? 1.06;
  const heroPosX = customPhoto?.offsetX ?? 50;
  const heroPosY = customPhoto?.offsetY ?? 15;

  const setCounts = new Map<string, number>();
  for (const art of character.artifacts) {
    if (art.set && art.set !== 'Conjunto') {
      setCounts.set(art.set, (setCounts.get(art.set) || 0) + 1);
    }
  }
  const activeSets = Array.from(setCounts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1]);

  const enkaMeta = ENKA_CHAR_ICONS[character.id];
  const constIcons: Array<string | null> = Array.from({ length: 6 }, (_, i) => {
    const iconName = enkaMeta?.Consts?.[i];
    if (iconName) return enkaAsset(iconName);
    const hoyoIcon = character.constellationIcons?.[i];
    return hoyoIcon || null;
  });

  const skillOrder = enkaMeta?.SkillOrder || [];
  const talentIcons: Array<string | null> = [0, 1, 2].map((i) => {
    const skillId = skillOrder[i];
    const iconName = skillId ? enkaMeta?.Skills?.[String(skillId)] : undefined;
    if (iconName) return enkaAsset(iconName);
    const hoyoIcon = character.talentIcons?.[i];
    return hoyoIcon || null;
  });

  const talentList = [
    {
      label:
        character.talentDetails?.[0]?.name ||
        liveLore?.talents?.[0]?.name ||
        'Ataque Normal',
      short: 'Normal',
      level: character.talents?.[0] ?? null,
      iconUrl: talentIcons[0],
      Icon: Swords,
      desc:
        character.talentDetails?.[0]?.desc ||
        liveLore?.talents?.[0]?.desc ||
        'Escala o dano de ataques normais, carregados e imersivos.'
    },
    {
      label:
        character.talentDetails?.[1]?.name ||
        liveLore?.talents?.[1]?.name ||
        'Habilidade Elemental',
      short: 'Skill (E)',
      level: character.talents?.[1] ?? null,
      iconUrl: talentIcons[1],
      Icon: Zap,
      desc:
        character.talentDetails?.[1]?.desc ||
        liveLore?.talents?.[1]?.desc ||
        'Habilidade principal elemental (gera partículas e aplica elemento).'
    },
    {
      label:
        character.talentDetails?.[2]?.name ||
        liveLore?.talents?.[2]?.name ||
        'Supremo',
      short: 'Burst (Q)',
      level: character.talents?.[2] ?? null,
      iconUrl: talentIcons[2],
      Icon: Flame,
      desc:
        character.talentDetails?.[2]?.desc ||
        liveLore?.talents?.[2]?.desc ||
        'Habilidade Suprema de alto impacto em rotação.'
    }
  ];

  const usefulSet = new Set(evaluation.idealBuild.usefulSubstats);

  const statsRows = character.stats
    ? [
        {
          label: 'Vida Máxima',
          value: character.stats.hp.toLocaleString('pt-BR'),
          highlight: usefulSet.has('hp') ? '#7dd3fc' : undefined,
          tip: evaluation.idealBuild.targets.hp
            ? `Meta ideal: ${evaluation.idealBuild.targets.hp.toLocaleString('pt-BR')} de Vida.`
            : 'Vida total do personagem com artefatos e arma.'
        },
        {
          label: 'ATQ',
          value: character.stats.atk.toLocaleString('pt-BR'),
          highlight: usefulSet.has('atk') ? '#fde68a' : undefined,
          tip: evaluation.idealBuild.targets.atk
            ? `Meta ideal: ${evaluation.idealBuild.targets.atk.toLocaleString('pt-BR')} de ATQ.`
            : 'ATQ total (não é o atributo principal deste kit).'
        },
        {
          label: 'DEF',
          value: character.stats.def.toLocaleString('pt-BR'),
          highlight: usefulSet.has('def') ? '#fbbf24' : undefined,
          tip: evaluation.idealBuild.targets.def
            ? `Meta ideal: ${evaluation.idealBuild.targets.def.toLocaleString('pt-BR')} de DEF.`
            : 'Defesa total acumulada.'
        },
        {
          label: 'Proficiência Elemental',
          value: String(character.stats.em),
          highlight: usefulSet.has('em') ? '#86efac' : undefined,
          tip: evaluation.idealBuild.targets.em
            ? `Meta ideal: ${evaluation.idealBuild.targets.em} de Proficiência.`
            : 'Amplifica dano de reações elementais.'
        },
        {
          label: 'Taxa Crítica',
          value: `${character.stats.critRate}%`,
          highlight: usefulSet.has('critRate') ? '#7dd3fc' : undefined,
          tip: evaluation.idealBuild.targets.critRate
            ? `Meta ideal: ${evaluation.idealBuild.targets.critRate}% Taxa Crítica.`
            : 'Taxa de acertos críticos.'
        },
        {
          label: 'Dano Crítico',
          value: `${character.stats.critDmg}%`,
          highlight: usefulSet.has('critDmg') ? '#fde68a' : undefined,
          tip: evaluation.idealBuild.targets.critDmg
            ? `Meta ideal: ${evaluation.idealBuild.targets.critDmg}% Dano Crítico.`
            : 'Multiplicador de dano crítico.'
        },
        {
          label: 'Recarga de Energia',
          value: `${character.stats.er}%`,
          highlight: usefulSet.has('er') ? '#d8b4fe' : undefined,
          tip: evaluation.idealBuild.targets.er
            ? `Meta ideal: ${evaluation.idealBuild.targets.er}% de Recarga para rotacionar o Supremo.`
            : 'Velocidade de recarga do Supremo.'
        },
        {
          label: character.stats.dmgBonusLabel,
          value: character.stats.dmgBonusValue,
          highlight: elTheme.color,
          tip: `Bônus elemental ativo aplicado diretamente aos ataques de ${character.element}.`
        }
      ]
    : [];

  // Exporta a ficha estilo Enka/Akasha em PNG de alta resolução (zero falha de CORS)
  const handleExportPng = async () => {
    setExporting(true);
    try {
      const W = 1360;
      const H = 680;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, backdrop.c1);
      grad.addColorStop(1, backdrop.c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = backdrop.accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(12, 12, W - 24, H - 24);

      // Cabeçalho
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 42px Georgia, serif';
      ctx.fillText(character.name, 42, 74);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(
        `Nv.${character.level} · C${character.constellation} · ${character.element} · ${evaluation.tier} (${evaluation.idealScore}% Build Ideal)`,
        42,
        108
      );
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '16px sans-serif';
      ctx.fillText(
        `${nickname || 'Teyvat Nexus'}${uid ? ` · UID ${uid}` : ''} · ${evaluation.roleLabel}`,
        42,
        136
      );

      // Coluna de atributos
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(42, 164, 410, 290);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(42, 164, 410, 290);

      let sy = 198;
      for (const row of statsRows) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '15px sans-serif';
        ctx.fillText(row.label, 60, sy);
        ctx.fillStyle = row.highlight || '#ffffff';
        ctx.font = 'bold 17px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(row.value, 434, sy);
        ctx.textAlign = 'left';
        sy += 33;
      }

      // Resumo da Build Ideal à direita
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(476, 164, 842, 290);
      ctx.strokeRect(476, 164, 842, 290);

      ctx.fillStyle = evaluation.tierColor;
      ctx.font = 'bold 34px monospace';
      ctx.fillText(
        `TIER ${evaluation.tier} · ${evaluation.idealScore}% IDEAL`,
        502,
        214
      );
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '18px monospace';
      ctx.fillText(
        `RV Útil: ${evaluation.totalRv}%  |  CV: ${evaluation.totalCv}  |  ${character.weapon.name} (Nv.${character.weapon.level} R${character.weapon.refinement})`,
        502,
        250
      );

      let dy = 294;
      ctx.font = '16px sans-serif';
      for (const line of evaluation.diagnostics.slice(0, 3)) {
        ctx.fillStyle = line.startsWith('✓') ? '#4ade80' : '#fde68a';
        ctx.fillText(line.slice(0, 88), 502, dy);
        dy += 30;
      }
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px sans-serif';
      ctx.fillText(
        `Peças ideais: Areia ${evaluation.idealBuild.recommendedMainStats.sands} · Cálice ${evaluation.idealBuild.recommendedMainStats.goblet} · Tiara ${evaluation.idealBuild.recommendedMainStats.circlet}`,
        502,
        425
      );

      // 5 Artefatos no rodapé
      const cardW = 246;
      const gap = 12;
      evaluation.pieceEvals.slice(0, 5).forEach(({ piece, cv, rv, tier }, idx) => {
        const ax = 42 + idx * (cardW + gap);
        const ay = 478;
        ctx.fillStyle = 'rgba(0,0,0,0.48)';
        ctx.fillRect(ax, ay, cardW, 174);
        ctx.strokeStyle = tier.color;
        ctx.lineWidth = 2;
        ctx.strokeRect(ax, ay, cardW, 174);

        ctx.fillStyle = tier.color;
        ctx.font = 'bold 13px monospace';
        ctx.fillText(`${rv}% RV · ${cv.toFixed(1)} CV`, ax + 12, ay + 24);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(`${piece.slot} (+${piece.level})`, ax + 12, ay + 46);
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(piece.mainStat.slice(0, 26), ax + 12, ay + 68);

        let subY = ay + 94;
        for (const sub of piece.substats.slice(0, 4)) {
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '12px sans-serif';
          ctx.fillText(
            sub.label
              .replace('Taxa Crítica', 'Taxa')
              .replace('Dano Crítico', 'Dano C.')
              .replace('Proficiência Elemental', 'Prof.')
              .replace('Recarga de Energia', 'Recarga'),
            ax + 12,
            subY
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px monospace';
          ctx.textAlign = 'right';
          ctx.fillText(`${sub.value}${sub.isPercent ? '%' : ''}`, ax + cardW - 12, subY);
          ctx.textAlign = 'left';
          subY += 20;
        }
      });

      const link = document.createElement('a');
      link.download = `teyvat-nexus-${character.name.toLowerCase().replace(/\s+/g, '-')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setExporting(false);
    }
  };

  const buildConstellationInfo = (cNum: number, unlocked: boolean): TooltipInfo => {
    const detail = character.constellationDetails?.[cNum - 1];
    const lore = liveLore?.constellations?.[cNum - 1];
    const name = detail?.name || lore?.name;
    const effect = detail?.effect || lore?.desc;
    const fallbackDesc =
      cNum === 3 || cNum === 5
        ? 'Aumenta o nível de um talento principal em +3.'
        : cNum === 6
          ? 'Constelação máxima — libera o pico de poder do kit.'
          : 'Aprimora mecânicas e multiplicadores do personagem.';
    return {
      title: name
        ? `C${cNum} · ${name}`
        : `${character.name} · Constelação C${cNum}`,
      subtitle: unlocked ? 'Ativa' : `Bloqueada (atual C${character.constellation})`,
      lines: [effect || fallbackDesc],
      accent: unlocked ? elTheme.color : '#94a3b8'
    };
  };

  const renderConstellationTip = (
    e: React.MouseEvent<HTMLElement>,
    cNum: number,
    unlocked: boolean
  ) => {
    showTipAt(e, buildConstellationInfo(cNum, unlocked));
  };

  return (
    <div className="space-y-3">
      {/* Barra de Ações (incluindo Exportar Card PNG estilo Enka!) */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => void handleExportPng()}
          disabled={exporting}
          className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          {exporting ? 'Exportando...' : 'Baixar Card PNG'}
        </button>
        {onZoom && (
          <button
            type="button"
            onClick={onZoom}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/45 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-300/50"
          >
            <Expand className="h-3.5 w-3.5" />
            Ampliar Arte
          </button>
        )}
        {onOpenThemeStudio && (
          <button
            type="button"
            onClick={onOpenThemeStudio}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/45 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-300/50"
          >
            <ImagePlus className="h-3.5 w-3.5 text-amber-300" />
            Trocar Foto / Ultimate
          </button>
        )}
        {onNavigateRankings && (
          <button
            type="button"
            onClick={onNavigateRankings}
            className="flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:brightness-110"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Ver Builds da Conta
          </button>
        )}
      </div>

      {/* CARD PANORÂMICO INTERATIVO UNIFICADO (Enka + Build Ideal) */}
      <section
        data-element={character.element}
        className="nx-keep-dark-card relative overflow-hidden rounded-2xl shadow-2xl"
        style={{
          background: backdrop.bg,
          border: `1.5px solid ${backdrop.border}`,
          boxShadow: `0 22px 54px rgba(0,0,0,0.65), 0 0 38px ${elTheme.glow}`
        }}
      >
        <div className="nexus-starfield pointer-events-none absolute inset-0 opacity-65" />

        {/* Mini-notificação discreta ancorada no ponto clicado (sem pop-up cobrindo a tela!) */}
        {pinnedTip && (
          <div
            className="nx-keep-dark-text fixed z-50 w-72 rounded-xl border border-amber-300/45 bg-slate-950/95 p-3 text-left text-[11px] shadow-2xl backdrop-blur-md"
            style={
              tooltipPos
                ? {
                    left: `${Math.max(12, Math.min(typeof window !== 'undefined' ? window.innerWidth - 300 : 600, tooltipPos.x - 144))}px`,
                    top: `${Math.max(12, Math.min(typeof window !== 'undefined' ? window.innerHeight - 220 : 400, tooltipPos.y - 10))}px`
                  }
                : { right: '16px', top: '80px' }
            }
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span
                  className="font-display text-xs font-extrabold"
                  style={{ color: pinnedTip.accent || '#f1c775' }}
                >
                  ✦ {pinnedTip.title}
                </span>
                {pinnedTip.subtitle && (
                  <div className="mt-0.5">
                    <span className="inline-block rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-200">
                      {pinnedTip.subtitle}
                    </span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPinnedTip(null)}
                className="shrink-0 rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 hover:bg-white/15 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-line text-[11px] leading-relaxed text-slate-200">
              {pinnedTip.lines.join('\n\n')}
            </p>
          </div>
        )}

        {/* Tooltip Compacto Estilo Enka (segue exatamente o elemento sob o cursor!) */}
        {tooltip && !pinnedTip && (
          <div
            className="nx-keep-dark-text pointer-events-none fixed z-50 w-72 rounded-xl border border-amber-300/45 bg-slate-950/95 px-3 py-2 text-left text-[11px] shadow-2xl"
            style={
              tooltipPos
                ? {
                    left: `${Math.max(16, Math.min(typeof window !== 'undefined' ? window.innerWidth - 304 : 600, tooltipPos.x - 144))}px`,
                    top: `${Math.max(16, tooltipPos.y - 12)}px`,
                    transform: 'translateY(-100%)'
                  }
                : {
                    left: '50%',
                    bottom: '24px',
                    transform: 'translateX(-50%)'
                  }
            }
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-display text-xs font-bold" style={{ color: tooltip.accent || '#f1c775' }}>
                ✦ {tooltip.title}
              </span>
              {tooltip.subtitle && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-slate-200">
                  {tooltip.subtitle}
                </span>
              )}
            </div>
            <p className="mt-1 line-clamp-4 leading-snug text-slate-200">
              {tooltip.lines.join(' · ')}
            </p>
          </div>
        )}

        {/* CORPO PRINCIPAL: Enka.Network (3 colunas + Radar na aba Builds) OU Akasha.cv (aba Personagens intacta!) */}
        {variant === 'enka' ? (
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12">
            {/* COLUNA 1 ENKA (Esquerda): Arte Full-Bleed + C1-C6 na direita + Talentos embaixo */}
            <div className="relative min-h-[420px] overflow-hidden lg:col-span-4">
              <img
                src={heroImageUrl}
                alt={character.name}
                className="h-full w-full object-cover transition-transform duration-500"
                style={{
                  transform: `scale(${heroZoom})`,
                  objectPosition: `${heroPosX}% ${heroPosY}%`,
                  WebkitMaskImage:
                    'linear-gradient(to right, #000 66%, transparent 100%)',
                  maskImage: 'linear-gradient(to right, #000 66%, transparent 100%)'
                }}
                onError={(e) => {
                  e.currentTarget.src = character.avatarUrl;
                }}
              />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/80 via-black/35 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

              <div className="absolute left-4 top-3.5 z-20">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-black/55 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-amber-200 backdrop-blur">
                  Enka Showcase
                </span>
                <h2 className="mt-1 font-display text-2xl font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                  {character.name}
                </h2>
                <div className="mt-0.5 flex items-center gap-2.5 text-xs font-semibold text-white/90 drop-shadow">
                  <span>Nv. {character.level}/90</span>
                  <span className="inline-flex items-center gap-1 text-amber-200">
                    <Heart className="h-3 w-3 fill-amber-200/40" />
                    {character.friendship}
                  </span>
                  <ElementIcon element={character.element} className="h-4 w-4" color={elTheme.color} />
                </div>
              </div>

              {/* Coluna vertical C1-C6 estilo Enka (borda direita da arte) */}
              <div className="absolute right-3 top-14 z-20 flex flex-col gap-2">
                {[1, 2, 3, 4, 5, 6].map((cNum) => {
                  const unlocked = cNum <= character.constellation;
                  const iconUrl = constIcons[cNum - 1];
                  return (
                    <button
                      key={cNum}
                      type="button"
                      onMouseEnter={(e) => renderConstellationTip(e, cNum, unlocked)}
                      onMouseLeave={() => setTooltip(null)}
                      onClick={() => setPinnedTip(buildConstellationInfo(cNum, unlocked))}
                      className={`relative flex h-9 w-9 items-center justify-center rounded-full border-2 backdrop-blur-md transition hover:scale-110 ${
                        unlocked ? 'text-white shadow-lg' : 'border-white/20 bg-black/65 text-slate-400'
                      }`}
                      style={
                        unlocked
                          ? {
                              borderColor: elTheme.color,
                              background: `radial-gradient(circle, ${elTheme.glow}, rgba(10,14,24,0.88))`
                            }
                          : undefined
                      }
                    >
                      {iconUrl ? (
                        <img
                          src={iconUrl}
                          alt={`C${cNum}`}
                          className={`h-6 w-6 object-contain ${unlocked ? 'opacity-100' : 'opacity-35 grayscale'}`}
                        />
                      ) : (
                        <span className="text-[10px] font-bold">C{cNum}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Talentos horizontais na base esquerda (estilo clássico Enka.Network) */}
              <div className="absolute bottom-3.5 left-4 z-20 flex items-center gap-3">
                {talentList.map(({ label, short, level, iconUrl, Icon, desc }) => {
                  const crowned = level !== null && level >= 10;
                  return (
                    <button
                      key={short}
                      type="button"
                      onClick={() =>
                        setPinnedTip({
                          title: `${label} (${short})`,
                          subtitle: level !== null ? `Nv. ${level}${crowned ? ' · Coroado 👑' : ''}` : 'Sem dados',
                          lines: [desc],
                          accent: crowned ? '#fbbf24' : elTheme.color
                        })
                      }
                      className="flex flex-col items-center transition hover:scale-110"
                    >
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-full border-2 bg-slate-950/85 p-1.5 ${
                          crowned ? 'border-amber-300' : 'border-white/30'
                        }`}
                      >
                        {iconUrl ? (
                          <img src={iconUrl} alt={label} className="h-full w-full object-contain" />
                        ) : (
                          <Icon className="h-4 w-4 text-white" />
                        )}
                      </div>
                      <span
                        className={`-mt-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-extrabold leading-none ${
                          crowned
                            ? 'border-amber-200 bg-amber-400 text-slate-950'
                            : 'border-white/30 bg-slate-950 text-white'
                        }`}
                      >
                        {level ?? '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* COLUNA 2 ENKA (Centro): Arma + Tabela Vertical de Atributos + Radar Calibrado */}
            <div className="flex flex-col justify-between border-y border-white/10 p-4 lg:col-span-4 lg:border-x lg:border-y-0">
              <div>
                {/* Arma estilo Enka */}
                <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/12 bg-black/35 p-2.5">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-amber-300/45 bg-gradient-to-br from-amber-500/20 to-black/60 p-1">
                    {character.weapon.iconUrl ? (
                      <img src={character.weapon.iconUrl} alt={character.weapon.name} className="h-full w-full object-contain" />
                    ) : (
                      <Swords className="m-auto h-7 w-7 text-amber-300" />
                    )}
                    <span className="absolute bottom-0 left-0 right-0 bg-black/75 text-center text-[9px] text-amber-300">
                      {'★'.repeat(character.weapon.rarity)}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold text-white">{character.weapon.name}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                      {character.weapon.baseAtk !== null && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-white">ATQ {character.weapon.baseAtk}</span>
                      )}
                      {character.weapon.subStat && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">{character.weapon.subStat}</span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 font-mono text-[11px]">
                      <span className="font-bold text-amber-300">R{character.weapon.refinement}</span>
                      <span className="text-slate-300">Nv. {character.weapon.level}/90</span>
                    </div>
                  </div>
                </div>

                {/* Tabela Vertical de Atributos estilo Enka */}
                <div className="space-y-0.5 rounded-xl border border-white/10 bg-black/25 p-2">
                  {statsRows.map((row) => (
                    <div key={row.label} className="flex items-center justify-between rounded-lg px-2 py-1 text-xs hover:bg-white/5">
                      <span className="text-white/80">{row.label}</span>
                      <span className="font-mono text-sm font-extrabold" style={{ color: row.highlight || '#ffffff' }}>
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Gráfico Radar Calibrado + Selo da Build Ideal integrados no estilo Enka */}
              <div className="mt-3 flex flex-col items-center rounded-xl border border-white/10 bg-black/30 p-3">
                <RadarChart axes={evaluation.radarAxes} color={elTheme.color} />
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  <BuildTierSeal tier={evaluation.tier} score={evaluation.idealScore} size="md" />
                  <span className="rounded-lg border border-white/15 bg-black/45 px-2.5 py-1 font-mono text-xs font-bold text-white">
                    {evaluation.totalRv}% RV
                  </span>
                </div>
              </div>
            </div>

            {/* COLUNA 3 ENKA (Direita): Pilha Vertical dos 5 Artefatos (icônico do Enka.Network!) */}
            <div className="flex flex-col justify-between gap-2 p-4 lg:col-span-4">
              {evaluation.pieceEvals.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/25 p-4 text-center text-xs text-slate-300">
                  Nenhum artefato detalhado disponível neste personagem.
                </div>
              ) : (
                evaluation.pieceEvals.map(({ piece: art, cv, rv, tier }) => {
                  const parts = art.mainStat.trim().split(/\s+/);
                  const val = parts.length > 1 ? parts[parts.length - 1] : '';
                  const lbl = parts.length > 1 ? parts.slice(0, -1).join(' ') : art.mainStat;
                  const shortLbl = lbl
                    .replace('Dano Crítico', 'Dano C.')
                    .replace('Taxa Crítica', 'Taxa C.')
                    .replace('Proficiência Elemental', 'Prof.')
                    .replace('Recarga de Energia', 'Recarga')
                    .replace('Bônus de Dano ', 'Dano ')
                    .replace('Bônus de Cura', 'Cura');

                  return (
                    <div
                      key={art.slot}
                      className="flex items-center gap-2.5 rounded-xl bg-black/45 px-2.5 py-2 transition hover:bg-black/60"
                      style={{ border: `1.5px solid ${tier.color}` }}
                    >
                      {/* Artefato + Principal (esquerda da faixa Enka) */}
                      <div className="flex w-[98px] shrink-0 items-center gap-2 border-r border-white/10 pr-2">
                        <div className="relative shrink-0">
                          <img src={art.iconUrl} alt={art.slot} className="h-10 w-10 object-contain drop-shadow" />
                          <span className="absolute -bottom-1 -right-1 rounded bg-black/85 px-1 font-mono text-[9px] font-bold text-amber-200">
                            +{art.level}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="truncate text-[9px] font-semibold text-slate-300">{shortLbl}</div>
                          <div className="font-mono text-xs font-extrabold text-white">{val}</div>
                          <div className="mt-0.5 font-mono text-[9px] font-bold" style={{ color: tier.color }}>
                            {rv}% RV
                          </div>
                        </div>
                      </div>

                      {/* 4 Substatus em grade 2x2 (clássico Enka.Network) */}
                      <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-2 gap-y-1 text-[10px]">
                        {art.substats.map((sub, idx) => {
                          const statKey = mapSubstatLabelToKey(sub.label, sub.isPercent);
                          const isUseful = statKey ? usefulSet.has(statKey) : false;
                          const isCrit = statKey === 'critRate' || statKey === 'critDmg';
                          return (
                            <div key={idx} className="flex items-center justify-between gap-1 truncate">
                              <span
                                className={`truncate ${
                                  isCrit ? 'text-amber-200' : isUseful ? 'text-emerald-300' : 'text-white/45'
                                }`}
                              >
                                {sub.label
                                  .replace('Taxa Crítica', 'Taxa')
                                  .replace('Dano Crítico', 'Dano C.')
                                  .replace('Proficiência Elemental', 'Prof.')
                                  .replace('Recarga de Energia', 'Recarga')}
                              </span>
                              <span
                                className={`shrink-0 font-mono font-bold ${
                                  isCrit ? 'text-amber-100' : isUseful ? 'text-emerald-200' : 'text-white/60'
                                }`}
                              >
                                +{sub.value}
                                {sub.isPercent ? '%' : ''}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      <span className="hidden font-mono text-[9px] text-slate-400 sm:inline">
                        {cv.toFixed(0)}CV
                      </span>
                    </div>
                  );
                })
              )}

              {activeSets.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {activeSets.map(([setName, count]) => (
                    <span
                      key={setName}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300"
                    >
                      {setName} ×{count >= 4 ? 4 : 2}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
        <>
        {/* CORPO PRINCIPAL (Proporção & Limpeza Fiel ao Akasha.cv — aba Personagens intacta!) */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12">
          {/* ZONA ESQUERDA: Arte Full-Bleed + C1-C6 + Talentos */}
          <div className="relative min-h-[370px] overflow-hidden lg:col-span-5">
            <img
              src={heroImageUrl}
              alt={character.name}
              className="h-full w-full object-cover transition-transform duration-500"
              style={{
                transform: `scale(${heroZoom})`,
                objectPosition: `${heroPosX}% ${heroPosY}%`,
                WebkitMaskImage:
                  'linear-gradient(to right, #000 62%, transparent 100%)',
                maskImage: 'linear-gradient(to right, #000 62%, transparent 100%)'
              }}
              onError={(e) => {
                e.currentTarget.src = character.avatarUrl;
              }}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/35 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />

            <div className="absolute left-4 top-3.5 z-20">
              <div className="flex items-baseline gap-2.5">
                <h2 className="font-display text-2xl font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] sm:text-3xl">
                  {character.name}
                </h2>
                {nickname && (
                  <span className="text-xs font-medium text-white/75 drop-shadow">
                    {nickname}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-3 text-xs font-semibold text-white/90 drop-shadow">
                <span>Nv. {character.level} / 90</span>
                <span className="inline-flex items-center gap-1 text-amber-200">
                  <Heart className="h-3 w-3 fill-amber-200/40" />
                  {character.friendship}
                </span>
                <span className="inline-flex items-center gap-1 text-white/85">
                  <ElementIcon element={character.element} className="h-3.5 w-3.5" color={elTheme.color} />
                  {character.region}
                </span>
              </div>
            </div>

            {/* Coluna C1-C6 com ÍCONES OFICIAIS DO ENKA.NETWORK (idêntico ao Enka/Akasha!) */}
            <div className="absolute left-3.5 top-20 z-20 flex flex-col gap-2">
              {[1, 2, 3, 4, 5, 6].map((cNum) => {
                const unlocked = cNum <= character.constellation;
                const iconUrl = constIcons[cNum - 1];
                return (
                  <button
                    key={cNum}
                    type="button"
                    onMouseEnter={(e) => renderConstellationTip(e, cNum, unlocked)}
                    onMouseLeave={() => setTooltip(null)}
                    onClick={() => setPinnedTip(buildConstellationInfo(cNum, unlocked))}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 backdrop-blur-md transition duration-200 hover:scale-110 ${
                      unlocked
                        ? 'text-white shadow-lg'
                        : 'border-white/20 bg-black/65 text-slate-400 hover:border-white/45'
                    }`}
                    style={
                      unlocked
                        ? {
                            borderColor: elTheme.color,
                            background: `radial-gradient(circle, ${elTheme.glow}, rgba(10,14,24,0.88))`,
                            boxShadow: `0 0 14px ${elTheme.glow}`
                          }
                        : undefined
                    }
                  >
                    {iconUrl ? (
                      <img
                        src={iconUrl}
                        alt={`C${cNum}`}
                        className={`h-7 w-7 object-contain ${
                          unlocked
                            ? 'opacity-100 drop-shadow-[0_0_6px_rgba(255,255,255,0.45)]'
                            : 'opacity-35 grayscale'
                        }`}
                      />
                    ) : (
                      <span
                        className={`text-[11px] font-bold ${
                          unlocked ? 'text-white' : 'text-slate-400 opacity-60'
                        }`}
                      >
                        C{cNum}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Coluna 3 Talentos com ÍCONES OFICIAIS DO ENKA.NETWORK (nível 100% visível!) */}
            <div className="absolute bottom-7 right-4 z-20 flex flex-col gap-3.5">
              {talentList.map(({ label, short, level, iconUrl, Icon, desc }) => {
                const crowned = level !== null && level >= 10;
                const boosted = level !== null && level >= 11;
                return (
                  <button
                    key={short}
                    type="button"
                    onMouseEnter={(e) =>
                      showTipAt(e, {
                        title: `${label} (${short})`,
                        subtitle:
                          level !== null
                            ? `Nv. ${level}${crowned ? ' 👑' : ''}`
                            : 'Sem dados',
                        lines: [desc],
                        accent: crowned ? '#fbbf24' : elTheme.color
                      })
                    }
                    onMouseLeave={() => setTooltip(null)}
                    onClick={() =>
                      setPinnedTip({
                        title: `${label} (${short})`,
                        subtitle:
                          level !== null
                            ? `Nv. ${level}${crowned ? ' · Coroado 👑' : ''}`
                            : 'Sem dados',
                        lines: [desc],
                        accent: crowned ? '#fbbf24' : elTheme.color
                      })
                    }
                    className="group relative flex flex-col items-center transition hover:scale-110"
                  >
                    <div
                      className={`relative z-10 flex h-12 w-12 items-center justify-center rounded-full border-2 bg-slate-950/85 p-1.5 ${
                        crowned ? 'border-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.45)]' : 'border-white/30'
                      }`}
                    >
                      {iconUrl ? (
                        <img
                          src={iconUrl}
                          alt={label}
                          className="h-full w-full object-contain drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]"
                        />
                      ) : (
                        <Icon
                          className="h-5 w-5"
                          style={{ color: crowned ? '#fbbf24' : '#ffffff' }}
                        />
                      )}
                    </div>
                    <span
                      className={`relative z-20 -mt-1.5 min-w-[26px] rounded-full border px-2 py-0.5 text-center font-mono text-[11px] font-extrabold leading-none shadow-md ${
                        boosted
                          ? 'border-sky-300 bg-sky-500 text-slate-950'
                          : crowned
                            ? 'border-amber-200 bg-amber-400 text-slate-950'
                            : 'border-white/30 bg-slate-950 text-white'
                      }`}
                    >
                      {level !== null ? level : '—'}
                    </span>
                    {crowned && (
                      <Crown className="absolute -right-1 -top-1 z-30 h-3.5 w-3.5 fill-amber-300 text-amber-300 drop-shadow" />
                    )}
                  </button>
                );
              })}
            </div>

            {uid && (
              <div className="absolute bottom-3 left-16 z-20 font-mono text-xs font-semibold text-white/80 drop-shadow">
                {uid}
              </div>
            )}
          </div>

          {/* ZONA CENTRAL: Arma + Atributos Destacados pelo Kit + Conjuntos */}
          <div className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-4">
            <div
              onMouseEnter={() =>
                setTooltip({
                  title: character.weapon.name,
                  subtitle: `${'★'.repeat(character.weapon.rarity)} · R${character.weapon.refinement} · Nv.${character.weapon.level}`,
                  lines: [
                    character.weapon.baseAtk !== null ? `ATQ Base: ${character.weapon.baseAtk}` : '',
                    character.weapon.subStat || ''
                  ].filter(Boolean),
                  accent: '#fbbf24'
                })
              }
              onMouseLeave={() => setTooltip(null)}
              className="mb-3 flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-black/25 p-2.5 transition hover:border-amber-300/50 hover:bg-black/40"
            >
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-amber-300/45 bg-gradient-to-br from-amber-500/20 to-black/60 p-1">
                {character.weapon.iconUrl ? (
                  <img
                    src={character.weapon.iconUrl}
                    alt={character.weapon.name}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Swords className="m-auto h-7 w-7 text-amber-300" />
                )}
                <span className="absolute bottom-0 left-0 right-0 bg-black/70 text-center text-[9px] leading-tight text-amber-300">
                  {'★'.repeat(character.weapon.rarity)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-sm font-bold text-white">
                  {character.weapon.name}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  {character.weapon.baseAtk !== null && (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-white">
                      ATQ {character.weapon.baseAtk}
                    </span>
                  )}
                  {character.weapon.subStat && (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">
                      {character.weapon.subStat}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2 font-mono text-[11px]">
                  <span className="font-bold text-amber-300">R{character.weapon.refinement}</span>
                  <span className="text-slate-300">Nv. {character.weapon.level} / 90</span>
                </div>
              </div>
            </div>

            {statsRows.length > 0 ? (
              <div className="space-y-1">
                {statsRows.map((row) => (
                  <div
                    key={row.label}
                    onMouseEnter={() =>
                      setTooltip({
                        title: `${row.label}: ${row.value}`,
                        lines: [row.tip],
                        accent: row.highlight || elTheme.color
                      })
                    }
                    onMouseLeave={() => setTooltip(null)}
                    className="flex cursor-default items-center justify-between rounded-lg px-2 py-1 text-xs transition hover:bg-white/10"
                  >
                    <span className="flex items-center gap-1.5 text-white/85">
                      <Shield className="h-3 w-3 opacity-50" />
                      {row.label}
                    </span>
                    <span
                      className="font-mono text-sm font-extrabold"
                      style={{ color: row.highlight || '#ffffff' }}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/15 bg-black/25 p-4 text-center text-xs text-slate-300">
                Sincronize sua conta para exibir atributos exatos.
              </div>
            )}

            {activeSets.length > 0 && (
              <div className="mt-3 space-y-1 border-t border-white/10 pt-2.5">
                {activeSets.map(([setName, count]) => (
                  <div
                    key={setName}
                    onMouseEnter={() =>
                      setTooltip({
                        title: `Conjunto: ${setName}`,
                        subtitle: `${count >= 4 ? '4 peças ativas' : '2 peças ativas'}`,
                        lines: ['Bônus de conjunto de artefatos ativo neste personagem.'],
                        accent: '#4ade80'
                      })
                    }
                    onMouseLeave={() => setTooltip(null)}
                    className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300"
                  >
                    <span className="truncate">{setName}</span>
                    <span className="ml-2 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-200">
                      ×{count >= 4 ? 4 : 2}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ZONA DIREITA: Gráfico Radar Calibrado + Nota da Build Ideal */}
          <div className="flex flex-col items-center justify-center p-4 lg:col-span-3">
            <RadarChart axes={evaluation.radarAxes} color={elTheme.color} />

            {rankBadge && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                <span className="rounded-lg border border-sky-400/50 bg-sky-500/20 px-2.5 py-0.5 font-mono text-xs font-extrabold text-sky-200">
                  #{rankBadge.position} de {rankBadge.total}
                </span>
                <span className="rounded-lg border border-white/15 bg-black/45 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                  {rankBadge.focusLabel}
                </span>
              </div>
            )}

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
              <BuildTierSeal
                tier={evaluation.tier}
                score={evaluation.idealScore}
                size="lg"
              />
              <span className="rounded-lg border border-white/20 bg-black/40 px-2.5 py-1 font-mono text-xs font-bold text-white">
                {evaluation.totalRv}% RV
              </span>
            </div>
            <div className="mt-1.5 text-center text-[11px] text-white/75">
              {evaluation.roleLabel}
            </div>
          </div>
        </div>

        {/* RODAPÉ: 5 Artefatos com RV% Útil + Substatus Prioritários Destacados */}
        <div className="relative z-10 border-t border-white/10 bg-black/25 p-3.5 sm:p-4">
          {evaluation.pieceEvals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-black/25 p-4 text-center text-xs text-slate-300">
              Nenhum artefato detalhado disponível neste personagem.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {evaluation.pieceEvals.map(({ piece: art, cv, rv, tier }) => (
                <div
                  key={art.slot}
                  onMouseEnter={() =>
                    setTooltip({
                      title: `${art.slot} — ${art.set}`,
                      subtitle: `+${art.level} · ${rv}% RV útil · ${cv.toFixed(1)} CV (${tier.label})`,
                      lines: [`Principal: ${art.mainStat}`],
                      accent: tier.color
                    })
                  }
                  onMouseLeave={() => setTooltip(null)}
                  className="group relative flex items-center gap-2.5 rounded-xl bg-black/45 p-2.5 transition duration-200 hover:-translate-y-0.5 hover:bg-black/60"
                  style={{
                    border: `1.5px solid ${tier.color}`,
                    boxShadow: rv >= 400 ? `0 0 14px ${tier.color}33` : undefined
                  }}
                >
                  <span
                    className="absolute left-1.5 top-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] font-extrabold"
                    style={{ color: tier.color }}
                  >
                    {rv}% RV
                  </span>
                  <span className="absolute right-1.5 top-1 rounded bg-black/70 px-1 py-0.5 font-mono text-[9px] text-slate-300">
                    {cv.toFixed(0)} CV
                  </span>

                  <div className="flex w-[72px] shrink-0 flex-col items-center pt-4">
                    <img
                      src={art.iconUrl}
                      alt={art.slot}
                      className="h-11 w-11 object-contain drop-shadow"
                    />
                    {(() => {
                      const parts = art.mainStat.trim().split(/\s+/);
                      const val = parts.length > 1 ? parts[parts.length - 1] : '';
                      const lbl = parts.length > 1 ? parts.slice(0, -1).join(' ') : art.mainStat;
                      const shortLbl = lbl
                        .replace('Dano Crítico', 'Dano C.')
                        .replace('Taxa Crítica', 'Taxa C.')
                        .replace('Proficiência Elemental', 'Prof.')
                        .replace('Recarga de Energia', 'Recarga')
                        .replace('Bônus de Dano ', 'Dano ')
                        .replace('Bônus de Cura', 'Cura');
                      return (
                        <div className="mt-1 flex w-full flex-col items-center rounded bg-black/75 px-1 py-0.5 text-center leading-tight">
                          <span className="max-w-full truncate text-[9px] font-semibold text-slate-300">
                            {shortLbl}
                          </span>
                          {val && (
                            <span className="font-mono text-[11px] font-extrabold text-white">
                              {val}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5 pt-3 text-[11px] leading-tight">
                    {art.substats.map((sub, idx) => {
                      const statKey = mapSubstatLabelToKey(sub.label, sub.isPercent);
                      const isUseful = statKey ? usefulSet.has(statKey) : false;
                      const isCritRate = statKey === 'critRate';
                      const isCritDmg = statKey === 'critDmg';
                      const labelColor = isCritRate
                        ? 'text-sky-300'
                        : isCritDmg
                          ? 'text-amber-300'
                          : isUseful
                            ? 'text-emerald-300'
                            : 'text-white/45';
                      const valColor = isCritRate
                        ? 'text-sky-200'
                        : isCritDmg
                          ? 'text-amber-200'
                          : isUseful
                            ? 'text-emerald-200'
                            : 'text-white/60';

                      const rolls = estimateRollCount(sub.label, sub.value, sub.isPercent);
                      return (
                        <div key={idx} className="space-y-0.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className={`truncate text-[10px] ${labelColor}`}>
                              {sub.label
                                .replace('Taxa Crítica', 'Taxa')
                                .replace('Dano Crítico', 'Dano C.')
                                .replace('Proficiência Elemental', 'Prof.')
                                .replace('Recarga de Energia', 'Recarga')}
                            </span>
                            <span className={`shrink-0 font-mono font-bold ${valColor}`}>
                              +{sub.value}
                              {sub.isPercent ? '%' : ''}
                            </span>
                          </div>
                          {/* Roll dots estilo Akasha (indica quantas rolagens caíram nesse substat) */}
                          <div className="flex items-center gap-0.5">
                            {Array.from({ length: rolls }).map((_, rIdx) => (
                              <span
                                key={rIdx}
                                className="h-1 w-1 rounded-full"
                                style={{
                                  backgroundColor: isCritRate
                                    ? '#7dd3fc'
                                    : isCritDmg
                                      ? '#fde68a'
                                      : isUseful
                                        ? '#4ade80'
                                        : 'rgba(255,255,255,0.22)'
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Faixa Guia da Build Ideal do Personagem */}
          <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-xl border border-white/10 bg-black/35 p-3 text-xs lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Build Ideal Recomendada — {character.name}
              </div>
              <p className="text-[11px] leading-relaxed text-slate-200">
                {evaluation.idealBuild.tip}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                <span className="rounded bg-white/10 px-2 py-0.5 text-amber-200">
                  Areia: <strong>{evaluation.idealBuild.recommendedMainStats.sands}</strong>
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 text-amber-200">
                  Cálice: <strong>{evaluation.idealBuild.recommendedMainStats.goblet}</strong>
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 text-amber-200">
                  Tiara: <strong>{evaluation.idealBuild.recommendedMainStats.circlet}</strong>
                </span>
              </div>
            </div>

            <div className="border-t border-white/10 pt-2 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                Diagnóstico da Sua Build
              </div>
              <div className="space-y-1 text-[11px]">
                {evaluation.diagnostics.length > 0 ? (
                  evaluation.diagnostics.map((d, i) => (
                    <div
                      key={i}
                      className={`flex items-start gap-1.5 ${
                        d.startsWith('✓') ? 'text-emerald-300' : 'text-slate-200'
                      }`}
                    >
                      {d.startsWith('✓') && (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{d.replace(/^✓\s*/, '')}</span>
                    </div>
                  ))
                ) : (
                  <span className="text-slate-400">Sincronize atributos para ver o diagnóstico.</span>
                )}
              </div>
            </div>

            <div className="border-t border-white/10 pt-2 lg:col-span-3 lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Conjuntos Ideais
              </div>
              <ul className="space-y-1 text-[11px] text-slate-200">
                {evaluation.idealBuild.recommendedSets.map((s) => (
                  <li key={s} className="truncate">
                    • {s}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        </>
        )}
      </section>
    </div>
  );
}
