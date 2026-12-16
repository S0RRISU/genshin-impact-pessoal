'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Copy,
  Crown,
  ExternalLink,
  Gift,
  MapPin,
  Pause,
  Play,
  Sparkles,
  Target,
  Trophy
} from 'lucide-react';
import { ElementIcon } from '@/components/ElementIcon';
import {
  ELEMENT_THEME,
  getOfficialNationInsignia,
  getRegionAtmosphere,
  getRegionBackgroundImage
} from '@/lib/assets';
import { evaluateBuild } from '@/lib/cv';
import { calculatePity } from '@/components/WishesView';
import type {
  CharacterBuild,
  CharacterGoal,
  HomeSectionsConfig,
  MainTab,
  PlayerProfile,
  WishBanner,
  WishEntry
} from '@/types/nexus';

interface OverviewViewProps {
  profile: PlayerProfile | null;
  loadingProfile: boolean;
  profileError: string | null;
  selectedChar: CharacterBuild | null;
  onSelectChar: (charId: string) => void;
  goals: CharacterGoal[];
  wishes: Record<WishBanner, WishEntry[]>;
  activeBanner: WishBanner;
  guaranteed: Record<WishBanner, boolean>;
  resin: number | null;
  sections: HomeSectionsConfig;
  onOpenCharacterDetail: (charId: string) => void;
  onNavigateTab: (tab: MainTab) => void;
  onOpenSyncModal: (mode?: 'uid' | 'cookies' | 'json') => void;
}

const MAIN_NATION_RULES: Array<{
  key: string;
  match: RegExp;
  element: 'Anemo' | 'Geo' | 'Electro' | 'Dendro' | 'Hydro' | 'Pyro' | 'Cryo';
}> = [
  { key: 'mondstadt', match: /^mondstadt$/i, element: 'Anemo' },
  { key: 'liyue', match: /^liyue$/i, element: 'Geo' },
  { key: 'inazuma', match: /^inazuma$/i, element: 'Electro' },
  { key: 'sumeru', match: /^sumeru$/i, element: 'Dendro' },
  { key: 'fontaine', match: /^fontaine$/i, element: 'Hydro' },
  { key: 'natlan', match: /^natlan$/i, element: 'Pyro' },
  { key: 'nod-krai', match: /nod[\s-]?krai/i, element: 'Cryo' },
  { key: 'snezhnaya', match: /snezhnaya/i, element: 'Cryo' }
];

function getNationRule(name: string) {
  const clean = name.trim();
  return MAIN_NATION_RULES.find((r) => r.match.test(clean)) || null;
}

export function OverviewView({
  profile,
  loadingProfile,
  profileError,
  selectedChar,
  onSelectChar,
  goals,
  wishes,
  activeBanner,
  guaranteed,
  resin,
  sections,
  onOpenCharacterDetail,
  onNavigateTab,
  onOpenSyncModal
}: OverviewViewProps) {
  const [autoRotate, setAutoRotate] = useState(true);
  const [heroIdx, setHeroIdx] = useState(0);
  const [expandedRegionId, setExpandedRegionId] = useState<string | null>(null);
  const [failedRegionIcons, setFailedRegionIcons] = useState<Record<string, boolean>>({});
  const [redeemCodes, setRedeemCodes] = useState<
    Array<{ code: string; rewards: string }>
  >([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/codes')
      .then((r) => (r.ok ? r.json() : { codes: [] }))
      .then((data: { codes?: Array<{ code: string; rewards: string }> }) => {
        if (active && Array.isArray(data?.codes)) {
          setRedeemCodes(data.codes);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const copyRedeemCode = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode((c) => (c === code ? null : c)), 1800);
  };

  const chars = profile?.characters || [];
  const heroPool = chars.slice(0, Math.min(chars.length, 14));
  const heroChar = heroPool.length > 0 ? heroPool[heroIdx % heroPool.length] : selectedChar;
  const heroEl = heroChar ? ELEMENT_THEME[heroChar.element] : null;
  const heroRegionAtm = getRegionAtmosphere(heroChar?.region);

  // Top builds pela proximidade REAL da Build Ideal (memoizado para zero lag!)
  const evaluatedBuilds = useMemo(
    () =>
      chars
        .map((ch) => ({ ch, evalData: evaluateBuild(ch) }))
        .filter((item) => item.ch.stats !== null && item.evalData.idealScore > 0)
        .sort((a, b) => b.evalData.idealScore - a.evalData.idealScore),
    [chars]
  );
  const topIdealBuilds = evaluatedBuilds.slice(0, 4);
  const ssBuildCount = evaluatedBuilds.filter(
    (b) => b.evalData.tier === 'SS' || b.evalData.tier === 'S+'
  ).length;

  useEffect(() => {
    if (!autoRotate || heroPool.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % heroPool.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [autoRotate, heroPool.length]);

  const stepHeroChar = (dir: -1 | 1) => {
    if (heroPool.length <= 1) return;
    setHeroIdx((prev) => (prev + dir + heroPool.length) % heroPool.length);
  };

  const activeWishes = wishes[activeBanner] || [];
  const pity = calculatePity(activeWishes);
  const maxPity = activeBanner === 'weapon' ? 80 : 90;

  const hasResin = resin !== null;
  const missingResin = hasResin ? Math.max(0, 200 - resin) : 0;
  const fullH = Math.floor((missingResin * 8) / 60);
  const fullM = (missingResin * 8) % 60;
  const resinFullAt =
    hasResin && missingResin > 0
      ? new Date(Date.now() + missingResin * 8 * 60_000).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit'
        })
      : null;
  const resinPct = hasResin ? Math.min(100, Math.round((resin / 200) * 100)) : 0;

  const allExplorations = profile?.explorations || [];
  // Organiza APENAS as 8 nações principais em ordem canônica (sub-regiões ficam na aba Exploração)
  const explorations = useMemo(() => {
    const matched = MAIN_NATION_RULES.map((rule) =>
      allExplorations.find((r) => rule.match.test(r.name.trim()))
    ).filter((r): r is NonNullable<typeof r> => Boolean(r));
    if (matched.length > 0) return matched;
    return allExplorations.filter((r) => !r.parentId || r.parentId === 0).slice(0, 8);
  }, [allExplorations]);
  const expandedRegion = explorations.find((r) => r.id === expandedRegionId) || null;
  const regionAtm = getRegionAtmosphere(selectedChar?.region);

  const getPrimaryStatPreview = (ch: CharacterBuild) => {
    if (!ch.stats) return `${ch.element} · Nv.${ch.level}`;
    const evalData = evaluateBuild(ch);
    const scale = evalData.idealBuild.scalingStat;
    if (scale === 'def') return `DEF ${ch.stats.def.toLocaleString('pt-BR')} · ${ch.stats.critRate}/${ch.stats.critDmg}`;
    if (scale === 'hp') return `Vida ${ch.stats.hp.toLocaleString('pt-BR')} · ER ${ch.stats.er}%`;
    if (scale === 'em') return `Prof. ${ch.stats.em} · ER ${ch.stats.er}%`;
    if (scale === 'er') return `Recarga ${ch.stats.er}% · Vida ${ch.stats.hp.toLocaleString('pt-BR')}`;
    return `ATQ ${ch.stats.atk.toLocaleString('pt-BR')} · ${ch.stats.critRate}/${ch.stats.critDmg}`;
  };

  return (
    <div className="space-y-5">
      {/* 1. HERO EDITORIAL FULL-BLEED (Arte livre e sem corte no PC + compacto no Mobile) */}
      {sections.hero && (
        <section className="nexus-celestial-card relative min-h-[310px] overflow-hidden rounded-2xl transition-all duration-500">
          {/* Atmosfera do personagem em destaque */}
          <div
            className="nexus-starfield pointer-events-none absolute inset-0 opacity-90"
            style={{
              background: heroEl
                ? `radial-gradient(ellipse at 74% 45%, ${heroEl.glow}, transparent 58%), radial-gradient(ellipse at 12% 20%, color-mix(in srgb, ${heroRegionAtm.accent} 24%, transparent), transparent 55%)`
                : 'radial-gradient(ellipse at 50% 35%, rgba(241, 199, 117, 0.2), transparent 72%)'
            }}
          />

          {/* Splash Art FULL-BLEED no Desktop (fusão 100% contínua, zero costura vertical!) */}
          {heroChar && (
            <div className="pointer-events-none absolute inset-y-0 right-0 z-[2] hidden w-[72%] overflow-hidden lg:block">
              <div
                className="absolute right-[12%] top-1/2 h-80 w-80 -translate-y-1/2 rounded-full opacity-45"
                style={{
                  background: `radial-gradient(circle, ${heroEl?.color || '#f1c775'} 0%, transparent 72%)`
                }}
              />
              <img
                key={heroChar.id}
                src={heroChar.splashUrl}
                alt={heroChar.name}
                className="nx-hero-zoom h-full w-full object-contain object-right-bottom"
                style={{
                  WebkitMaskImage:
                    'linear-gradient(to right, transparent 0%, transparent 14%, rgba(0,0,0,0.4) 34%, #000 58%, #000 92%, transparent 100%)',
                  maskImage:
                    'linear-gradient(to right, transparent 0%, transparent 14%, rgba(0,0,0,0.4) 34%, #000 58%, #000 92%, transparent 100%)'
                }}
                onError={(e) => {
                  e.currentTarget.src = heroChar.avatarUrl;
                }}
              />
            </div>
          )}

          <div className="relative z-10 flex flex-col justify-between gap-5 p-5 sm:p-7 lg:flex-row lg:items-end">
            {/* Lado Esquerdo: Identidade + Métricas Únicas da Conta */}
            <div className="w-full max-w-xl">
              <div className="mb-2.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-200">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-black/35 px-2.5 py-0.5 backdrop-blur-sm">
                  <Crown className="h-3 w-3 text-amber-300" />
                  {profile ? `AR ${profile.level} · Mundo ${profile.worldLevel || 8}` : 'Teyvat Nexus'}
                </span>
                {profile && (
                  <span className="font-mono text-slate-300">UID {profile.uid}</span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[10px] tracking-normal text-slate-200 backdrop-blur-sm">
                  <MapPin className="h-3 w-3 text-amber-300" />
                  {heroRegionAtm.name}
                </span>
              </div>

              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white drop-shadow sm:text-4xl">
                {profile ? `Olá, ${profile.nickname}` : 'Bem-vindo ao Teyvat Nexus'}
              </h1>
              <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-300 sm:text-sm">
                {profile?.signature
                  ? profile.signature
                  : heroChar
                    ? `${heroRegionAtm.subtitle} · ${chars.length} personagens sincronizados na conta.`
                    : profileError || 'Entre na sua conta ou digite seu UID público para carregar seus personagens, builds ideais e exploração.'}
              </p>

              {!profile && !loadingProfile && (
                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenSyncModal('uid')}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110"
                  >
                    Digitar meu UID
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('account')}
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-300/45 bg-black/45 px-4 py-2 text-xs font-bold text-amber-200 transition hover:border-amber-300/80 hover:bg-black/60"
                  >
                    Fazer Login / Conectar Conta
                  </button>
                </div>
              )}

              {/* Barra Única de Status da Conta com Ícones Oficiais do Genshin (2x3 sem estourar texto!) */}
              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => onNavigateTab('account')}
                  className="rounded-xl border border-sky-400/30 bg-black/50 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-sky-400/65"
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    <span>Resina</span>
                    <img
                      src="https://enka.network/ui/UI_ItemIcon_210.png"
                      alt="Resina Original"
                      className="h-5 w-5 object-contain"
                    />
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-sky-300">
                    {hasResin ? `${resin}/200` : '—'}
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-200"
                      style={{ width: `${resinPct}%` }}
                    />
                  </div>
                  <div className="mt-1 truncate text-[10px] text-slate-400">
                    {hasResin
                      ? missingResin === 0
                        ? 'Cheia agora'
                        : `Cheia às ${resinFullAt} (${fullH}h${fullM}m)`
                      : 'Conectar'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('exploration')}
                  className="rounded-xl border border-purple-400/30 bg-black/50 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-purple-400/65"
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    <span>Abismo</span>
                    <img
                      src="https://enka.network/ui/UI_ItemIcon_223.png"
                      alt="Abismo Espiral"
                      className="h-5 w-5 object-contain"
                    />
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-purple-300">
                    {profile ? profile.abyss : '—'}
                  </div>
                  <div className="mt-2 text-[10px] text-slate-400">Salas →</div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('exploration')}
                  className="rounded-xl border border-rose-400/30 bg-black/50 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-rose-400/65"
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    <span>Teatro</span>
                    <img
                      src="https://enka.network/ui/UI_ItemIcon_201.png"
                      alt="Teatro Imaginário"
                      className="h-5 w-5 object-contain"
                    />
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-rose-300">
                    {profile?.theater || '—'}
                  </div>
                  <div className="mt-2 truncate text-[10px] text-slate-400">
                    Imaginário →
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab(profile?.stygian ? 'exploration' : 'rankings')}
                  className="rounded-xl border border-orange-400/30 bg-black/50 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-orange-400/65"
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    <span>{profile?.stygian ? 'Confronto' : 'Builds SS'}</span>
                    <img
                      src="https://enka.network/ui/UI_ItemIcon_224.png"
                      alt={profile?.stygian ? 'Confronto Abissal' : 'Builds SS'}
                      className="h-5 w-5 object-contain"
                    />
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-orange-300">
                    {profile?.stygian || `${ssBuildCount} SS`}
                  </div>
                  <div className="mt-2 truncate text-[10px] text-slate-400">
                    {profile?.stygian ? 'Endgame →' : 'Builds Ideais →'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('exploration')}
                  className="rounded-xl border border-emerald-400/30 bg-black/50 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-emerald-400/65"
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    <span>Conquistas</span>
                    <img
                      src="https://enka.network/ui/UI_AchievementIcon_O001.png"
                      alt="Conquistas"
                      className="h-5 w-5 object-contain"
                    />
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-emerald-300">
                    {profile ? profile.achievements.toLocaleString('pt-BR') : '—'}
                  </div>
                  <div className="mt-2 text-[10px] text-slate-400">Exploração →</div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('showcase')}
                  className="rounded-xl border border-amber-400/35 bg-black/50 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-amber-300/70"
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    <span>Elenco</span>
                    <img
                      src={heroChar?.avatarUrl || 'https://enka.network/ui/UI_ItemIcon_224.png'}
                      alt="Elenco"
                      className="h-5 w-5 rounded-full object-cover ring-1 ring-amber-300/60"
                    />
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-amber-300">
                    {chars.length}
                  </div>
                  <div className="mt-2 text-[10px] text-amber-200">Cards →</div>
                </button>
              </div>
            </div>

            {/* Mobile Portrait + Pill Flutuante do Personagem em Destaque */}
            {heroChar && (
              <div className="flex flex-col items-center gap-2.5 lg:items-end">
                <button
                  type="button"
                  onClick={() => onOpenCharacterDetail(heroChar.id)}
                  className="relative h-56 w-full max-w-sm overflow-hidden lg:hidden"
                >
                  <img
                    key={`mob-${heroChar.id}`}
                    src={heroChar.splashUrl}
                    alt={heroChar.name}
                    className="nx-hero-zoom h-full w-full object-cover object-top"
                    style={{
                      WebkitMaskImage:
                        'radial-gradient(ellipse 78% 82% at 50% 44%, #000 50%, transparent 98%)',
                      maskImage:
                        'radial-gradient(ellipse 78% 82% at 50% 44%, #000 50%, transparent 98%)'
                    }}
                    onError={(e) => {
                      e.currentTarget.src = heroChar.avatarUrl;
                    }}
                  />
                </button>

                <div className="nx-keep-dark-text flex items-center gap-2.5 rounded-xl border border-white/15 bg-black/75 px-3.5 py-2">
                  <button
                    type="button"
                    onClick={() => onOpenCharacterDetail(heroChar.id)}
                    className="flex min-w-0 items-center gap-2 text-left"
                  >
                    <ElementIcon
                      element={heroChar.element}
                      className="h-5 w-5 shrink-0"
                      color={heroEl?.color}
                    />
                    <div className="min-w-0">
                      <div
                        data-element={heroChar.element}
                        className="nx-el-text truncate font-display text-base font-extrabold"
                      >
                        {heroChar.name}
                      </div>
                      <div className="truncate text-[11px] font-medium text-slate-200">
                        Nv.{heroChar.level} · C{heroChar.constellation} · {heroRegionAtm.name}
                      </div>
                    </div>
                  </button>

                  {heroPool.length > 1 && (
                    <div className="ml-1 flex shrink-0 items-center gap-1 border-l border-white/15 pl-2">
                      <button
                        type="button"
                        onClick={() => stepHeroChar(-1)}
                        aria-label="Personagem anterior"
                        className="rounded-lg border border-white/15 bg-black/40 p-1.5 text-slate-200 hover:border-amber-300/60"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAutoRotate((v) => !v)}
                        aria-label={autoRotate ? 'Pausar carrossel' : 'Retomar carrossel'}
                        className="rounded-lg border border-white/15 bg-black/40 p-1.5 text-amber-300 hover:border-amber-300/60"
                      >
                        {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => stepHeroChar(1)}
                        aria-label="Próximo personagem"
                        className="rounded-lg border border-white/15 bg-black/40 p-1.5 text-slate-200 hover:border-amber-300/60"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2. BENTO INTELIGENTE: Melhores Builds Ideais da Sua Conta + Metas & Pity */}
      {sections.panels && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Melhores Builds (focado na Build Ideal real, sem competição global) */}
          <div className="nexus-celestial-card rounded-2xl p-4 sm:p-5 lg:col-span-7">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <Trophy className="h-4 w-4 text-amber-300" />
                  Melhores Builds da Sua Conta
                </h2>
                <p className="text-[11px] text-slate-400">
                  Avaliados pela build ideal de cada personagem (DEF, Vida, Prof., Recarga e Crítico).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('rankings')}
                className="flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-200 hover:underline"
              >
                Ver Todos
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {topIdealBuilds.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {topIdealBuilds.map(({ ch, evalData }, idx) => {
                  const el = ELEMENT_THEME[ch.element];
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onOpenCharacterDetail(ch.id)}
                      className="group flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 p-3 text-left transition hover:-translate-y-0.5 hover:border-amber-300/55"
                    >
                      <div className="relative shrink-0">
                        <img
                          src={ch.avatarUrl}
                          alt={ch.name}
                          className="h-12 w-12 rounded-full border-2 object-cover"
                          style={{ borderColor: el.color }}
                        />
                        <span
                          className="nx-keep-dark-text absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-black/60 font-mono text-[10px] font-extrabold"
                          style={{ backgroundColor: evalData.tierColor, color: '#050914' }}
                        >
                          {evalData.tier}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-sm font-bold text-white">
                            #{idx + 1} {ch.name}
                          </span>
                          <span
                            className="shrink-0 font-mono text-xs font-extrabold"
                            style={{ color: evalData.tierColor }}
                          >
                            {evalData.idealScore}%
                          </span>
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {getPrimaryStatPreview(ch)}
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${evalData.idealScore}%`,
                              backgroundColor: evalData.tierColor
                            }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/15 bg-black/20 p-6 text-center text-xs text-slate-400">
                Sincronize sua conta para calcular o índice de Build Ideal dos seus personagens.
              </div>
            )}
          </div>

          {/* Coluna Compacta: Metas & Desejos (sem repetir Resina!) */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <button
              type="button"
              onClick={() => onNavigateTab('goals')}
              className="nexus-celestial-card flex flex-1 flex-col justify-between rounded-2xl p-4 text-left transition hover:border-amber-300/50"
            >
              <div className="mb-2 flex w-full items-center justify-between">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                  <Target className="h-4 w-4 text-emerald-300" />
                  Metas &amp; Pré-Farm ({goals.length})
                </h3>
                <span className="text-[11px] font-semibold text-amber-200">+ Gerenciar</span>
              </div>
              {goals.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Defina metas de constelação, arma e materiais de ascensão para seus próximos personagens.
                </p>
              ) : (
                <div className="w-full space-y-2">
                  {goals.slice(0, 2).map((goal) => {
                    const have = goal.materials.reduce((a, m) => a + m.have, 0);
                    const need = Math.max(1, goal.materials.reduce((a, m) => a + m.need, 0));
                    const pct = Math.min(100, Math.round((have / need) * 100));
                    return (
                      <div key={goal.id}>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="font-medium text-slate-200">
                            {goal.characterName} · C{goal.targetConstellation}
                          </span>
                          <span className="font-mono font-bold text-emerald-300">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('wishes')}
              className="nexus-celestial-card flex flex-1 flex-col justify-between rounded-2xl p-4 text-left transition hover:border-amber-300/50"
            >
              <div className="mb-2 flex w-full items-center justify-between">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Histórico de Desejos
                </h3>
                <span className="font-mono text-[11px] font-bold text-sky-300">
                  Pity {pity.since5}/{maxPity}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {activeWishes.length > 0
                    ? `${activeWishes.length} registros · ${guaranteed[activeBanner] ? '50/50 Garantido' : 'No 50/50'}`
                    : 'Nenhum desejo importado ainda'}
                </span>
                <span className="text-[11px] font-semibold text-amber-200">Abrir →</span>
              </div>
            </button>

            {/* Códigos de Resgate Ativos no Momento */}
            <div className="nexus-celestial-card rounded-2xl p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                  <Gift className="h-4 w-4 text-emerald-300" />
                  Códigos de Resgate Ativos
                </h3>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  {redeemCodes.length} ativo{redeemCodes.length === 1 ? '' : 's'}
                </span>
              </div>
              {redeemCodes.length === 0 ? (
                <p className="text-xs text-slate-400">Buscando códigos ativos da HoYoverse...</p>
              ) : (
                <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                  {redeemCodes.map((item) => (
                    <div
                      key={item.code}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-extrabold tracking-wide text-amber-200">
                          {item.code}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">{item.rewards}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => copyRedeemCode(item.code)}
                          className="rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-amber-300/50"
                          title="Copiar código"
                        >
                          {copiedCode === item.code ? (
                            <Check className="h-3 w-3 text-emerald-300" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                        <a
                          href={`https://genshin.hoyoverse.com/pt/gift?code=${encodeURIComponent(item.code)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/35"
                        >
                          Resgatar
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 3. UMA ÚNICA FAIXA LIMPA DO ELENCO */}
      {sections.roster && (
        <section className="nexus-celestial-card rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Elenco da Conta ({chars.length})
              </h2>
              <p className="text-[11px] text-slate-400">
                Clique para mudar o clima regional · duplo clique abre a ficha completa.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('showcase')}
              className="flex items-center gap-1 rounded-xl border border-amber-300/35 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/20"
            >
              Galeria em Cards
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {loadingProfile ? (
            <div className="py-5 text-center text-xs text-slate-400">
              Consultando personagens reais da conta...
            </div>
          ) : chars.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 py-5 text-center text-xs text-slate-400">
              {profileError || 'Nenhum personagem carregado. Use o botão Sync acima.'}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-2 pt-1">
              {chars.map((ch) => {
                const active = selectedChar?.id === ch.id;
                const el = ELEMENT_THEME[ch.element];
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectChar(ch.id)}
                    onDoubleClick={() => onOpenCharacterDetail(ch.id)}
                    className="group flex shrink-0 flex-col items-center gap-1 text-center"
                  >
                    <div
                      data-element={ch.element}
                      className={`relative h-14 w-14 rounded-full bg-slate-900 transition duration-200 sm:h-16 sm:w-16 ${
                        active
                          ? 'nx-el-frame scale-105'
                          : 'border-2 border-white/20 opacity-85 hover:scale-105 hover:opacity-100'
                      }`}
                      style={active ? { boxShadow: `0 0 18px ${el.glow}` } : undefined}
                    >
                      <img
                        src={ch.avatarUrl}
                        alt={ch.name}
                        loading="lazy"
                        className="h-full w-full rounded-full object-cover"
                      />
                      <span className="nx-keep-dark-text absolute inset-x-1 bottom-0 rounded-b-full bg-black/75 py-0.5 text-center font-mono text-[9px] font-bold text-amber-200">
                        C{ch.constellation}
                      </span>
                    </div>
                    <span
                      className={`max-w-[68px] truncate text-[10px] font-medium ${
                        active ? 'font-bold text-amber-200' : 'text-slate-300'
                      }`}
                    >
                      {ch.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4. EVOLUÇÃO NAS REGIÕES (2 colunas no Mobile / 4 no Desktop — compacto e legível no Claro e Escuro) */}
      {sections.exploration && (
        <section className="nexus-celestial-card rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
                <Compass className="h-4 w-4 text-amber-300" />
                Evolução nas Regiões
              </h3>
              <p className="text-[11px] text-slate-400">
                {explorations.length > 0
                  ? 'Toque em uma nação para expandir detalhes.'
                  : 'Conecte os cookies da HoYoLAB para carregar o progresso real de exploração.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                explorations.length > 0
                  ? onNavigateTab('exploration')
                  : onOpenSyncModal('cookies')
              }
              className="rounded-xl border border-amber-300/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
            >
              {explorations.length > 0 ? 'Ver todas →' : 'Sincronizar Cookies'}
            </button>
          </div>

          {explorations.length > 0 ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {explorations.slice(0, 8).map((reg) => {
                  const isSelected = expandedRegionId === reg.id;
                  const imgBg = getRegionBackgroundImage(reg.name);
                  const nationRule = getNationRule(reg.name);
                  const fallbackEl = nationRule?.element || 'Anemo';
                  const resolvedIcon = getOfficialNationInsignia(reg.name) || reg.iconUrl;
                  const showImgIcon = Boolean(resolvedIcon) && !failedRegionIcons[reg.id];
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => setExpandedRegionId(isSelected ? null : reg.id)}
                      className={`group relative overflow-hidden rounded-xl border p-3 text-left transition ${
                        isSelected
                          ? 'border-amber-300 shadow-lg'
                          : 'border-white/10 hover:border-amber-300/50'
                      }`}
                    >
                      <div
                        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-50 transition duration-500 group-hover:scale-105"
                        style={{ backgroundImage: `url(${imgBg})` }}
                      />
                      <div className="nx-region-card-scrim pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-slate-950/35" />

                      <div className="relative z-10">
                        <div className="mb-2 flex items-center justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {showImgIcon && resolvedIcon ? (
                              <img
                                src={resolvedIcon}
                                alt={reg.name}
                                className="nx-nation-badge h-5 w-5 shrink-0 rounded-md p-0.5 object-contain"
                                onError={() =>
                                  setFailedRegionIcons((prev) => ({ ...prev, [reg.id]: true }))
                                }
                              />
                            ) : (
                              <span className="nx-nation-badge flex h-5 w-5 shrink-0 items-center justify-center rounded-md p-0.5">
                                <ElementIcon
                                  element={fallbackEl}
                                  className="h-3.5 w-3.5"
                                  color={ELEMENT_THEME[fallbackEl].color}
                                />
                              </span>
                            )}
                            <span className="truncate text-xs font-bold text-white">
                              {reg.name}
                            </span>
                          </div>
                          <span className="flex shrink-0 items-center gap-0.5 font-mono text-[11px] font-extrabold text-amber-200">
                            {reg.percentage}%
                            {isSelected ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-amber-300"
                            style={{ width: `${Math.min(100, reg.percentage)}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {expandedRegion && (
                <div className="rounded-xl border border-amber-300/40 bg-black/35 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-display text-sm font-bold text-white">
                        {expandedRegion.name} · {expandedRegion.percentage}% explorado
                      </h4>
                      <p className="text-xs text-slate-400">
                        {expandedRegion.sevenStatueLevel
                          ? `Estátua dos Sete Nv.${expandedRegion.sevenStatueLevel}`
                          : ''}
                        {expandedRegion.sevenStatueLevel && expandedRegion.level > 0 ? ' · ' : ''}
                        {expandedRegion.level > 0 ? `Reputação Nv.${expandedRegion.level}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('exploration')}
                      className="flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
                    >
                      Ver detalhes
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-white/15 bg-black/20 p-4 text-center text-xs text-slate-400">
              Região ativa: <strong className="text-amber-200">{regionAtm.name}</strong> ({regionAtm.subtitle}).
            </div>
          )}
        </section>
      )}
    </div>
  );
}
