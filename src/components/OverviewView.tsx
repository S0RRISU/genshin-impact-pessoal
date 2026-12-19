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
import { AnimatedRing } from '@/components/AnimatedRing';
import { ElementIcon } from '@/components/ElementIcon';
import { EventCalendarModal, type CalendarEventItem } from '@/components/EventCalendarModal';
import { HomeLiveStatus } from '@/components/HomeLiveStatus';
import type { HoyolabDetailedNote } from '@/lib/hoyolab-server';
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
  redeemedCodes?: Record<string, boolean>;
  onToggleRedeemedCode?: (code: string) => void;
  onOpenCharacterDetail: (charId: string) => void;
  onOpenLibraryCharacter: (charName: string) => void;
  onOpenLibraryWeapon: (weaponName: string) => void;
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
  redeemedCodes: cloudRedeemedCodes,
  onToggleRedeemedCode,
  onOpenCharacterDetail,
  onOpenLibraryCharacter,
  onOpenLibraryWeapon,
  onNavigateTab,
  onOpenSyncModal
}: OverviewViewProps) {
  const [autoRotate, setAutoRotate] = useState(true);
  const [heroIdx, setHeroIdx] = useState(0);
  const [bannerSlideIdx, setBannerSlideIdx] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const [expandedRegionId, setExpandedRegionId] = useState<string | null>(null);
  const [failedRegionIcons, setFailedRegionIcons] = useState<Record<string, boolean>>({});
  const [redeemCodes, setRedeemCodes] = useState<
    Array<{ code: string; rewards: string }>
  >([]);
  const [liveBanners, setLiveBanners] = useState<{
    version: string;
    banners: Array<{
      id: number;
      name: string;
      endTime: number;
      characters: Array<{
        id: string;
        name: string;
        icon: string;
        element: string;
        rarity: number;
      }>;
      weapons?: Array<{
        id: string;
        name: string;
        icon: string;
        rarity: number;
      }>;
    }>;
  }>({ version: '', banners: [] });
  const [liveEvents, setLiveEvents] = useState<CalendarEventItem[]>([]);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarEventId, setCalendarEventId] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [localRedeemedCodes, setLocalRedeemedCodes] = useState<Record<string, boolean>>({});
  const redeemedCodes = cloudRedeemedCodes ?? localRedeemedCodes;

  useEffect(() => {
    try {
      const saved = localStorage.getItem('teyvat_nexus_redeemed_codes');
      if (saved) setLocalRedeemedCodes(JSON.parse(saved) as Record<string, boolean>);
    } catch {
      // ignora erro de localStorage
    }
  }, []);

  const markCodeRedeemed = (code: string) => {
    if (redeemedCodes[code]) return;
    if (onToggleRedeemedCode) {
      onToggleRedeemedCode(code);
      return;
    }
    setLocalRedeemedCodes((prev) => {
      if (prev[code]) return prev;
      const next = { ...prev, [code]: true };
      try {
        localStorage.setItem('teyvat_nexus_redeemed_codes', JSON.stringify(next));
      } catch {
        // ignora
      }
      return next;
    });
  };

  const toggleRedeemedCode = (code: string) => {
    if (onToggleRedeemedCode) {
      onToggleRedeemedCode(code);
      return;
    }
    setLocalRedeemedCodes((prev) => {
      const next = { ...prev, [code]: !prev[code] };
      try {
        localStorage.setItem('teyvat_nexus_redeemed_codes', JSON.stringify(next));
      } catch {
        // ignora
      }
      return next;
    });
  };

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
    fetch('/api/banners')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.banners)) {
          setLiveBanners({ version: data.version || '', banners: data.banners });
          if (Array.isArray(data.events)) {
            setLiveEvents(data.events);
          }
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
  const topIdealBuilds = evaluatedBuilds.slice(0, 6);
  const ssBuildCount = evaluatedBuilds.filter(
    (b) => b.evalData.tier === 'SS' || b.evalData.tier === 'S+'
  ).length;

  const activeBannerSlides = useMemo(() => {
    const slides: Array<{
      kind: 'character' | 'weapon';
      label: string;
      banner: (typeof liveBanners.banners)[number];
    }> = [];
    for (const b of liveBanners.banners) {
      const star5 = b.characters.find((c) => c.rarity === 5);
      if (star5) {
        slides.push({ kind: 'character', label: star5.name, banner: b });
      } else if (Array.isArray(b.weapons) && b.weapons.length > 0) {
        slides.push({ kind: 'weapon', label: 'Banner de Armas', banner: b });
      }
    }
    return slides;
  }, [liveBanners.banners]);

  useEffect(() => {
    if (bannerPaused || activeBannerSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setBannerSlideIdx((prev) => (prev + 1) % activeBannerSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [bannerPaused, activeBannerSlides.length]);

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
      {/* 1. HERO EDITORIAL FULL-BLEED IMPONENTE (sempre maior e mais majestoso que o Banner Atual!) */}
      {sections.hero && (
        <section className="nexus-celestial-card relative min-h-[375px] overflow-hidden rounded-2xl transition-all duration-500 sm:min-h-[410px]">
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

          {/* Controles Minimalistas do Carrossel no Topo Direito (apenas o player — nome fica na base!) */}
          {heroChar && heroPool.length > 1 && (
            <div className="relative z-20 flex items-center justify-end px-5 pt-4 sm:px-7 lg:absolute lg:right-5 lg:top-5 lg:px-0 lg:pt-0">
              <div className="flex items-center gap-1 rounded-full border border-white/15 bg-black/45 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => stepHeroChar(-1)}
                  aria-label="Personagem anterior"
                  className="rounded-full p-1.5 text-slate-200 transition hover:bg-white/10 hover:text-white"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  aria-label={autoRotate ? 'Pausar carrossel' : 'Retomar carrossel'}
                  className="rounded-full p-1.5 text-amber-300 transition hover:bg-white/10"
                >
                  {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => stepHeroChar(1)}
                  aria-label="Próximo personagem"
                  className="rounded-full p-1.5 text-slate-200 transition hover:bg-white/10 hover:text-white"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="relative z-10 flex min-h-[375px] flex-col justify-between gap-5 p-6 sm:min-h-[410px] sm:p-8 lg:flex-row lg:items-end">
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

              {profile && (
                <div className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-amber-300">
                  ✦ Bem-vindo ao Teyvat Nexus
                </div>
              )}
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white drop-shadow sm:text-4xl">
                {profile ? `Olá, ${profile.nickname}` : 'Bem-vindo ao Teyvat Nexus'}
              </h1>
              <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-300 sm:text-sm">
                {profile?.signature
                  ? profile.signature
                  : heroChar
                    ? `${heroRegionAtm.subtitle} · ${chars.length} personagens sincronizados na conta.`
                    : profileError || 'Conecte seu UID ou entre na sua conta para analisar builds ideais, metas e exploração.'}
              </p>

              {/* Geometria Mista Limpa e Simétrica: Linha 1 (Resina · Elenco · Conquistas) + Linha 2 (4 cápsulas de Endgame) */}
              <div className="mt-5 flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('account')}
                    className="col-span-2 group flex items-center gap-3 rounded-2xl border border-white/12 bg-black/45 px-3 py-2 text-left backdrop-blur-md transition hover:-translate-y-0.5 hover:border-amber-300/45 sm:col-span-1 sm:rounded-full sm:py-1.5 sm:pl-2 sm:pr-4"
                  >
                    <AnimatedRing percent={resinPct} size={44} strokeWidth={3.5} color="#7dd3fc">
                      <img
                        src="https://enka.network/ui/UI_ItemIcon_210.png"
                        alt="Resina"
                        className="h-5 w-5 object-contain"
                      />
                    </AnimatedRing>
                    <div>
                      <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                        Resina
                      </div>
                      <div className="font-mono text-sm font-extrabold text-white">
                        {hasResin ? `${resin}` : '—'}
                        <span className="text-[11px] font-normal text-slate-400">/200</span>
                      </div>
                      <div className="text-[9px] text-sky-200/80">
                        {hasResin
                          ? missingResin === 0
                            ? 'Cheia agora'
                            : `Cheia às ${resinFullAt}`
                          : 'Conectar'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('showcase')}
                    className="group flex items-center gap-2.5 rounded-2xl border border-white/12 bg-black/45 px-3 py-2 text-left backdrop-blur-md transition hover:-translate-y-0.5 hover:border-amber-300/45 sm:rounded-full sm:pl-2.5 sm:pr-4"
                  >
                    <img
                      src={heroChar?.avatarUrl || 'https://enka.network/ui/UI_ItemIcon_224.png'}
                      alt="Elenco"
                      className="h-9 w-9 rounded-full object-cover ring-2 ring-amber-300/40"
                    />
                    <div>
                      <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                        Elenco
                      </div>
                      <div className="font-mono text-sm font-extrabold text-white">
                        {chars.length}{' '}
                        <span className="text-[10px] font-medium text-amber-200">Cards</span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('exploration')}
                    className="group flex items-center gap-2.5 rounded-2xl border border-white/12 bg-black/45 px-3 py-2 text-left backdrop-blur-md transition hover:-translate-y-0.5 hover:border-amber-300/45 sm:rounded-full sm:pl-3 sm:pr-4"
                  >
                    <img
                      src="https://enka.network/ui/UI_AchievementIcon_O001.png"
                      alt="Conquistas"
                      className="h-7 w-7 object-contain"
                    />
                    <div>
                      <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                        Conquistas
                      </div>
                      <div className="font-mono text-sm font-extrabold text-white">
                        {profile ? profile.achievements.toLocaleString('pt-BR') : '—'}
                      </div>
                    </div>
                  </button>
                </div>

                {/* Linha 2: 4 Cápsulas de Endgame alinhadas em uma grade limpa */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('exploration')}
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/12 bg-black/40 px-3 py-2 text-xs font-semibold text-white backdrop-blur-md hover:border-violet-300/45"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-violet-400/40 bg-slate-900 p-0.5 shadow-sm">
                      <img
                        src="https://static.wikia.nocookie.net/gensin-impact/images/1/1c/Icon_Abyssal_Star.png"
                        alt="Abismo Espiral"
                        className="h-3.5 w-3.5 object-contain"
                      />
                    </span>
                    <span className="text-[11px] text-slate-400">Abismo</span>
                    <span className="font-mono text-[11px] font-bold text-white">
                      {profile ? profile.abyss : '—'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('exploration')}
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/12 bg-black/40 px-3 py-2 text-xs font-semibold text-white backdrop-blur-md hover:border-rose-300/45"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-rose-400/40 bg-slate-900 p-0.5 shadow-sm">
                      <img
                        src="https://static.wikia.nocookie.net/gensin-impact/images/1/15/System_Imaginarium_Theater.png"
                        alt="Teatro Imaginário"
                        className="h-3.5 w-3.5 object-contain"
                      />
                    </span>
                    <span className="text-[11px] text-slate-400">Teatro</span>
                    <span className="font-mono text-[11px] font-bold text-white">
                      {profile?.theater || '—'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('exploration')}
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/12 bg-black/40 px-3 py-2 text-xs font-semibold text-white backdrop-blur-md hover:border-orange-300/45"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-orange-400/40 bg-slate-900 p-0.5 shadow-sm">
                      <img
                        src="https://static.wikia.nocookie.net/gensin-impact/images/4/41/Stygian_Onslaught.png"
                        alt="Confronto Estígio"
                        className="h-3.5 w-3.5 rounded-full object-cover"
                      />
                    </span>
                    <span className="text-[11px] text-slate-400">Confronto</span>
                    <span className="font-mono text-[11px] font-bold text-white">
                      {profile?.stygian || '—'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('rankings')}
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/10 bg-black/40 px-3 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:-translate-y-0.5 hover:border-amber-300/45"
                  >
                    <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="text-[11px] text-slate-400">Builds</span>
                    <span className="font-mono text-[11px] font-bold text-amber-200">
                      {ssBuildCount} SS
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile Portrait + Cápsula Elegante com Nome do Personagem na base direita */}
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

                <button
                  type="button"
                  onClick={() => onOpenCharacterDetail(heroChar.id)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/50 px-3.5 py-1.5 text-left backdrop-blur-md transition hover:border-amber-300/60"
                >
                  <ElementIcon
                    element={heroChar.element}
                    className="h-4 w-4 shrink-0"
                    color={heroEl?.color}
                  />
                  <span className="max-w-[160px] truncate text-xs font-bold text-white">
                    {heroChar.name}
                  </span>
                  <span className="font-mono text-[10px] text-amber-200">
                    Nv.{heroChar.level} · C{heroChar.constellation}
                  </span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 1.2 RESUMO DO DIA (Bule, Comissões, Chefes, Transformador, Ganhos do Mês e Expedições) */}
      <HomeLiveStatus onOpenJourney={() => onNavigateTab('exploration')} />

      {/* 1.5 BANNER ATUAL EM CARROSSEL CINEMATOGRÁFICO (Personagens + Armas + Regional automático!) */}
      {activeBannerSlides.length > 0 && (() => {
        const currentSlide = activeBannerSlides[bannerSlideIdx % activeBannerSlides.length];
        if (!currentSlide) return null;
        const { banner, kind } = currentSlide;
        const daysLeft =
          banner.endTime > 0
            ? Math.max(0, Math.ceil((banner.endTime * 1000 - Date.now()) / 86_400_000))
            : null;

        return (
          <section
            onMouseEnter={() => setBannerPaused(true)}
            onMouseLeave={() => setBannerPaused(false)}
            className="nexus-celestial-card relative overflow-hidden rounded-2xl p-4 sm:p-6"
          >
            {/* Barra superior: Título + Abas dos Banners + Setas do Carrossel */}
            <div className="relative z-20 mb-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold text-white sm:text-base">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Banner Atual {liveBanners.version ? `· v${liveBanners.version}` : ''}
                </span>
                {daysLeft !== null && (
                  <span className="rounded-full border border-amber-300/35 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                    {daysLeft}d restantes
                  </span>
                )}
              </div>

              <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-0.5 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0">
                {activeBannerSlides.map((s, idx) => {
                  const isAct = idx === bannerSlideIdx % activeBannerSlides.length;
                  return (
                    <button
                      key={`${s.banner.id}-${idx}`}
                      type="button"
                      onClick={() => setBannerSlideIdx(idx)}
                      className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                        isAct
                          ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                          : 'border-white/15 bg-black/30 text-slate-300 hover:border-amber-300/50 hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
                {activeBannerSlides.length > 1 && (
                  <div className="ml-1 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setBannerSlideIdx(
                          (prev) => (prev - 1 + activeBannerSlides.length) % activeBannerSlides.length
                        )
                      }
                      aria-label="Banner anterior"
                      className="rounded-full border border-white/15 bg-black/30 p-1.5 text-slate-200 hover:border-amber-300/60"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBannerSlideIdx((prev) => (prev + 1) % activeBannerSlides.length)
                      }
                      aria-label="Próximo banner"
                      className="rounded-full border border-white/15 bg-black/30 p-1.5 text-slate-200 hover:border-amber-300/60"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* SLIDE DE PERSONAGEM (Anastasya, Danica ou Banner Regional) */}
            {kind === 'character' && (() => {
              const star5 = banner.characters.find((c) => c.rarity === 5);
              if (!star5) return null;
              const star4s = banner.characters.filter((c) => c.rarity === 4).slice(0, 4);
              const owned = chars.some(
                (c) =>
                  c.id === star5.id ||
                  c.name.toLowerCase() === star5.name.toLowerCase()
              );
              const bannerElKey = (
                ['Pyro', 'Hydro', 'Cryo', 'Electro', 'Anemo', 'Geo', 'Dendro'].includes(
                  star5.element
                )
                  ? star5.element
                  : 'Cryo'
              ) as keyof typeof ELEMENT_THEME;
              const bannerEl = ELEMENT_THEME[bannerElKey];
              const bigArtUrl = star5.icon.includes('UI_AvatarIcon_')
                ? star5.icon.replace('UI_AvatarIcon_', 'UI_Gacha_AvatarImg_')
                : `https://gi.yatta.moe/assets/UI/UI_Gacha_AvatarImg_${encodeURIComponent(star5.name.replace(/\s+/g, ''))}.png`;

              return (
                <div className="relative flex min-h-[210px] flex-col justify-between gap-4 sm:min-h-[235px] lg:flex-row lg:items-center">
                  <div
                    className="pointer-events-none absolute -inset-6 opacity-70"
                    style={{
                      background: `radial-gradient(ellipse at 74% 50%, ${bannerEl.glow}, transparent 58%)`
                    }}
                  />

                  {/* Arte Inteira Grande à Direita (Desktop) */}
                  <div className="pointer-events-none absolute -bottom-6 -right-6 -top-12 hidden w-[62%] items-center justify-end overflow-hidden lg:flex">
                    <img
                      key={star5.id}
                      src={bigArtUrl}
                      alt={star5.name}
                      className="h-full w-full object-contain object-right transition duration-500"
                      style={{
                        WebkitMaskImage:
                          'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.4) 22%, #000 50%, #000 94%, transparent 100%)',
                        maskImage:
                          'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.4) 22%, #000 50%, #000 94%, transparent 100%)'
                      }}
                      onError={(e) => {
                        if (e.currentTarget.src !== star5.icon) {
                          e.currentTarget.src = star5.icon;
                        }
                      }}
                    />
                  </div>

                  {/* Informações à Esquerda */}
                  <div className="relative z-10 max-w-lg space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                        style={{
                          borderColor: `${bannerEl.color}66`,
                          backgroundColor: `${bannerEl.color}20`,
                          color: bannerEl.color
                        }}
                      >
                        <ElementIcon
                          element={bannerElKey}
                          className="h-3.5 w-3.5"
                          color={bannerEl.color}
                        />
                        {bannerElKey}
                      </span>
                      <span className="text-xs font-bold text-amber-300">★★★★★</span>
                      {owned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-300">
                          <Check className="h-3 w-3" />
                          Adquirido na conta
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                        {star5.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-400">{banner.name}</p>
                    </div>

                    {star4s.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-slate-400">4★ em destaque:</span>
                        {star4s.map((s4) => (
                          <button
                            key={s4.id}
                            type="button"
                            onClick={() => onOpenLibraryCharacter(s4.name)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-purple-300/30 bg-black/30 py-0.5 pl-1 pr-2.5 text-[11px] font-semibold text-slate-200 transition hover:border-amber-300/60"
                          >
                            <img
                              src={s4.icon}
                              alt={s4.name}
                              className="h-5 w-5 rounded-full object-cover"
                            />
                            {s4.name}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenLibraryCharacter(star5.name)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow transition hover:bg-amber-300"
                      >
                        Ver Talentos &amp; Constelações
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('library')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/30 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-300/50"
                      >
                        Biblioteca Completa
                      </button>
                    </div>
                  </div>

                  {/* Arte Mobile */}
                  <div className="relative z-10 flex h-48 items-center justify-center lg:hidden">
                    <img
                      src={bigArtUrl}
                      alt={star5.name}
                      className="h-full w-auto object-contain"
                      onError={(e) => {
                        if (e.currentTarget.src !== star5.icon) {
                          e.currentTarget.src = star5.icon;
                        }
                      }}
                    />
                  </div>
                </div>
              );
            })()}

            {/* SLIDE DO BANNER DE ARMAS */}
            {kind === 'weapon' && (() => {
              const star5Weps = (banner.weapons || []).filter((w) => w.rarity === 5);
              const star4Weps = (banner.weapons || []).filter((w) => w.rarity === 4).slice(0, 5);
              return (
                <div className="relative z-10 min-h-[210px] space-y-3 sm:min-h-[235px]">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {star5Weps.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => onOpenLibraryWeapon(w.name)}
                        className="nx-lib-card-5 group flex items-center gap-4 rounded-2xl border p-4 text-left transition hover:-translate-y-0.5"
                      >
                        <img
                          src={w.icon}
                          alt={w.name}
                          className="h-20 w-20 shrink-0 object-contain drop-shadow-[0_8px_18px_rgba(245,158,11,0.35)] transition duration-300 group-hover:scale-110"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-amber-300">
                            ★★★★★ · Arma 5★ em Destaque
                          </div>
                          <div className="mt-0.5 truncate font-display text-base font-extrabold text-white">
                            {w.name}
                          </div>
                          <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-amber-200 group-hover:underline">
                            Ver Passiva R1/R5 &amp; Atributos
                            <ArrowRight className="h-3.5 w-3.5" />
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>

                  {star4Weps.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5">
                      <span className="text-[11px] font-bold text-purple-300">Armas 4★:</span>
                      {star4Weps.map((w4) => (
                        <button
                          key={w4.id}
                          type="button"
                          onClick={() => onOpenLibraryWeapon(w4.name)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300/25 bg-purple-500/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-amber-300/60"
                        >
                          <img src={w4.icon} alt={w4.name} className="h-5 w-5 object-contain" />
                          <span>{w4.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </section>
        );
      })()}

      {/* 2. BENTO EQUILIBRADO: Melhores Builds Ideais da Sua Conta (6 cards) + Metas, Desejos & Códigos */}
      {sections.panels && (
        <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
          {/* Melhores Builds (alinhado sem espaço vazio) */}
          <div className="nexus-celestial-card flex flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-7">
            <div>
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
          </div>

          {/* Coluna Direita Simétrica: Metas + Desejos lado a lado no topo & Códigos Ativos embaixo */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onNavigateTab('goals')}
                className="nexus-celestial-card flex flex-col justify-between rounded-2xl p-4 text-left transition hover:border-amber-300/50"
              >
                <div className="mb-2 flex w-full items-center justify-between gap-1">
                  <h3 className="flex items-center gap-1.5 font-display text-xs font-bold text-white">
                    <Target className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                    Metas ({goals.length})
                  </h3>
                  <span className="text-[10px] font-semibold text-amber-200">+ Gerenciar</span>
                </div>
                {goals.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    Crie metas de ascensão e pré-farm.
                  </p>
                ) : (
                  <div className="w-full space-y-2">
                    {goals.slice(0, 2).map((goal) => {
                      const have = goal.materials.reduce((a, m) => a + m.have, 0);
                      const need = Math.max(1, goal.materials.reduce((a, m) => a + m.need, 0));
                      const pct = Math.min(100, Math.round((have / need) * 100));
                      return (
                        <div key={goal.id}>
                          <div className="mb-1 flex justify-between text-[11px]">
                            <span className="truncate font-medium text-slate-200">
                              {goal.characterName} · C{goal.targetConstellation}
                            </span>
                            <span className="font-mono font-bold text-emerald-300">{pct}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-emerald-400"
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
                className="nexus-celestial-card flex flex-col justify-between rounded-2xl p-4 text-left transition hover:border-amber-300/50"
              >
                <div className="mb-2 flex w-full items-center justify-between gap-1">
                  <h3 className="flex items-center gap-1.5 font-display text-xs font-bold text-white">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    Desejos
                  </h3>
                  <span className="font-mono text-[10px] font-bold text-sky-300">
                    {pity.since5}/{maxPity}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] text-slate-400">
                    {activeWishes.length > 0
                      ? `${activeWishes.length} tiros · ${guaranteed[activeBanner] ? 'Garantido' : 'No 50/50'}`
                      : 'Importe seu histórico'}
                  </div>
                  <div className="text-[11px] font-semibold text-amber-200">Abrir Pity →</div>
                </div>
              </button>
            </div>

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
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {redeemCodes.map((item) => {
                    const isDone = Boolean(redeemedCodes[item.code]);
                    return (
                      <div
                        key={item.code}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition ${
                          isDone
                            ? 'border-white/5 bg-black/20 opacity-55'
                            : 'border-white/10 bg-black/35'
                        }`}
                      >
                        <div className="min-w-0">
                          <div
                            className={`font-mono text-xs font-extrabold tracking-wide ${
                              isDone ? 'text-slate-400 line-through' : 'text-amber-200'
                            }`}
                          >
                            {item.code}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">{item.rewards}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleRedeemedCode(item.code)}
                            title={isDone ? 'Desmarcar como resgatado' : 'Marcar como já resgatado'}
                            className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold transition ${
                              isDone
                                ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-300'
                                : 'border-white/15 bg-white/5 text-slate-300 hover:border-emerald-400/50'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                          </button>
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
                            onClick={() => markCodeRedeemed(item.code)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/35"
                          >
                            {isDone ? 'Resgatado' : 'Resgatar'}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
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

      {/* 3.5 CALENDÁRIO INTERATIVO DE EVENTOS & RESETS (Clicável, sem placeholders, com linha do tempo!) */}
      {liveEvents.length > 0 && (() => {
        const nowSec = Math.floor(Date.now() / 1000);
        const homeEvents = liveEvents
          .filter((ev) => Boolean(ev.imageUrl) && ev.status !== 'ended')
          .slice(0, 6);
        return (
          <section className="nexus-celestial-card rounded-2xl p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Calendário de Eventos {liveBanners.version ? `· v${liveBanners.version}` : ''}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Clique em qualquer evento para abrir a linha do tempo completa (em andamento, em breve e encerrados).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCalendarEventId(null);
                    setCalendarOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 shadow transition hover:bg-amber-300"
                >
                  Calendário Completo
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {homeEvents.map((ev) => {
                const daysLeft =
                  ev.endTime > nowSec
                    ? Math.max(0, Math.ceil((ev.endTime - nowSec) / 86400))
                    : null;
                const pct =
                  ev.startTime > 0 && ev.endTime > ev.startTime
                    ? Math.max(
                        5,
                        Math.min(
                          100,
                          Math.round(((nowSec - ev.startTime) / (ev.endTime - ev.startTime)) * 100)
                        )
                      )
                    : 50;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setCalendarEventId(ev.id);
                      setCalendarOpen(true);
                    }}
                    className="group flex items-center gap-3 overflow-hidden rounded-xl border border-white/10 bg-black/30 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-amber-300/55"
                  >
                    <img
                      src={ev.imageUrl}
                      alt={ev.name}
                      loading="lazy"
                      className="h-12 w-20 shrink-0 rounded-lg bg-black/40 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-1 text-xs font-bold text-white group-hover:text-amber-200">
                        {ev.name}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] font-semibold text-amber-300">
                        <span>
                          {daysLeft !== null
                            ? `${daysLeft}d restantes`
                            : ev.status === 'upcoming'
                              ? 'Em breve'
                              : 'Ativo na versão'}
                        </span>
                        <span className="text-slate-400">Detalhes →</span>
                      </div>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })()}

      <EventCalendarModal
        open={calendarOpen}
        version={liveBanners.version}
        events={liveEvents}
        initialEventId={calendarEventId}
        onClose={() => setCalendarOpen(false)}
      />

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
                  : 'Sincronize sua conta para ver o progresso real de exploração.'}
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
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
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

                      {/* Geometria circular radial por região (sem barras retas genéricas!) */}
                      <div className="relative z-10 flex items-center justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          {showImgIcon && resolvedIcon ? (
                            <img
                              src={resolvedIcon}
                              alt={reg.name}
                              className="nx-nation-badge h-6 w-6 shrink-0 rounded-full p-0.5 object-contain"
                              onError={() =>
                                setFailedRegionIcons((prev) => ({ ...prev, [reg.id]: true }))
                              }
                            />
                          ) : (
                            <span className="nx-nation-badge flex h-6 w-6 shrink-0 items-center justify-center rounded-full p-0.5">
                              <ElementIcon
                                element={fallbackEl}
                                className="h-4 w-4"
                                color={ELEMENT_THEME[fallbackEl].color}
                              />
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white">{reg.name}</div>
                            <div className="text-[10px] font-medium text-slate-300">
                              {isSelected ? 'Ocultar' : 'Detalhes'}
                            </div>
                          </div>
                        </div>

                        {/* Anel circular de progresso vivo (0% → N% na 1ª vez que aparece!) */}
                        <AnimatedRing
                          percent={reg.percentage}
                          size={44}
                          strokeWidth={3}
                          color={ELEMENT_THEME[fallbackEl].color}
                        />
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
