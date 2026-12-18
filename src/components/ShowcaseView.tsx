'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Film,
  LayoutGrid,
  Sparkles,
  Target
} from 'lucide-react';
import { BuildCardStudio } from '@/components/BuildCardStudio';
import { BuildTierSeal } from '@/components/BuildTierSeal';
import { CardElementAura } from '@/components/CardElementAura';
import { ElementIcon } from '@/components/ElementIcon';
import { ELEMENT_THEME } from '@/lib/assets';
import { evaluateBuild } from '@/lib/cv';
import { playChime } from '@/lib/sound';
import type {
  CharacterBuild,
  CharacterGoal,
  ElementType,
  MainTab,
  ThemeConfig
} from '@/types/nexus';

interface ShowcaseViewProps {
  characters: CharacterBuild[];
  selectedCharId: string;
  nickname?: string;
  uid?: string;
  mode: 'gallery' | 'detail';
  onChangeMode: (mode: 'gallery' | 'detail') => void;
  onSelectChar: (id: string) => void;
  onHoverChar?: (char: CharacterBuild | null) => void;
  goals: CharacterGoal[];
  theme: ThemeConfig;
  onOpenThemeStudio: () => void;
  onNavigateTab: (tab: MainTab) => void;
}

// Cache em memória no cliente para GIFs/vídeos de Ultimate 5★ já resolvidos
const burstMediaCache = new Map<string, string | null>();
const burstInFlight = new Map<string, Promise<string | null>>();

async function fetchBurstMedia(
  charName: string,
  animMode: 'tcg' | 'cutscene'
): Promise<string | null> {
  const key = `${animMode}:${charName.toLowerCase()}`;
  if (burstMediaCache.has(key)) return burstMediaCache.get(key) ?? null;
  if (burstInFlight.has(key)) return burstInFlight.get(key)!;

  const p = fetch(
    `/api/burst-media?name=${encodeURIComponent(charName)}&mode=${animMode}`
  )
    .then((r) => (r.ok ? r.json() : { url: null }))
    .then((data: { url?: string | null }) => {
      const url = data?.url || null;
      burstMediaCache.set(key, url);
      burstInFlight.delete(key);
      return url;
    })
    .catch(() => {
      burstMediaCache.set(key, null);
      burstInFlight.delete(key);
      return null;
    });

  burstInFlight.set(key, p);
  return p;
}

/** Moldura Metálica 3D Chanfrada (Ouro 5★ / Prata Forjada 4★) com Cantos Côncavos e Relevo Real */
function ConcaveRarityFrame({
  hovered,
  elementColor,
  rarity,
  idSuffix
}: {
  hovered: boolean;
  elementColor: string;
  rarity: 4 | 5;
  idSuffix: string;
}) {
  const gradId = `nxFrameGrad_${rarity}_${idSuffix}`;
  const bevelHiId = `nxFrameHi_${rarity}_${idSuffix}`;
  const bevelLoId = `nxFrameLo_${rarity}_${idSuffix}`;
  const isSilver = rarity === 4;
  return (
    <svg
      viewBox="0 0 220 340"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        {isSilver ? (
          <>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="18%" stopColor="#e2e8f0" />
              <stop offset="44%" stopColor="#ffffff" />
              <stop offset="68%" stopColor="#94a3b8" />
              <stop offset="88%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id={bevelHiId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
              <stop offset="50%" stopColor="#cbd5e1" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#1e293b" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id={bevelLoId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0f172a" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#475569" stopOpacity="0.45" />
            </linearGradient>
          </>
        ) : (
          <>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6b440d" />
              <stop offset="18%" stopColor="#f8e196" />
              <stop offset="44%" stopColor="#fff8d6" />
              <stop offset="68%" stopColor="#d49b2f" />
              <stop offset="88%" stopColor="#f5d57a" />
              <stop offset="100%" stopColor="#5c3808" />
            </linearGradient>
            <linearGradient id={bevelHiId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.95" />
              <stop offset="48%" stopColor="#f7df96" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#452806" stopOpacity="0.88" />
            </linearGradient>
            <linearGradient id={bevelLoId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1c1104" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#784d10" stopOpacity="0.5" />
            </linearGradient>
          </>
        )}
      </defs>

      {/* 1. Sulco de profundidade escuro espesso seguindo os cantos côncavos PARA DENTRO */}
      <path
        d="M 15 2.5 L 205 2.5 A 13 13 0 0 0 217.5 15 L 217.5 325 A 13 13 0 0 0 205 337.5 L 15 337.5 A 13 13 0 0 0 2.5 325 L 2.5 15 A 13 13 0 0 0 15 2.5 Z"
        fill="none"
        stroke={`url(#${bevelLoId})`}
        strokeWidth={hovered ? 9.4 : 8.2}
        vectorEffect="non-scaling-stroke"
      />

      {/* 2. Corpo metálico principal 3D encorpado com cantos côncavos PARA DENTRO (ouro 5★ / prata 4★) */}
      <path
        d="M 15 2 L 205 2 A 13 13 0 0 0 218 15 L 218 325 A 13 13 0 0 0 205 338 L 15 338 A 13 13 0 0 0 2 325 L 2 15 A 13 13 0 0 0 15 2 Z"
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth={hovered ? 6.4 : 5.4}
        vectorEffect="non-scaling-stroke"
      />

      {/* 3. Bisel especular superior seguindo os cantos côncavos PARA DENTRO */}
      <path
        d="M 16 3.5 L 204 3.5 A 12.5 12.5 0 0 0 216.5 16 L 216.5 324 A 12.5 12.5 0 0 0 204 336.5 L 16 336.5 A 12.5 12.5 0 0 0 3.5 324 L 3.5 16 A 12.5 12.5 0 0 0 16 3.5 Z"
        fill="none"
        stroke={`url(#${bevelHiId})`}
        strokeWidth="1.45"
        vectorEffect="non-scaling-stroke"
      />

      {/* 4. Filete interno côncavo ornamental (mantém o charme dos cantos curvados para dentro sem vazar fora!) */}
      <path
        d="M 19.5 7.5 L 200.5 7.5 A 12 12 0 0 0 212.5 19.5 L 212.5 320.5 A 12 12 0 0 0 200.5 332.5 L 19.5 332.5 A 12 12 0 0 0 7.5 320.5 L 7.5 19.5 A 12 12 0 0 0 19.5 7.5 Z"
        fill="none"
        stroke={
          hovered
            ? elementColor
            : isSilver
              ? 'rgba(226, 232, 240, 0.58)'
              : 'rgba(247, 223, 150, 0.6)'
        }
        strokeWidth={hovered ? 1.5 : 1.1}
        strokeOpacity={hovered ? 0.95 : 0.72}
        vectorEffect="non-scaling-stroke"
      />

      {/* 5. Cravos/Gemas metálicas 3D nos 4 cantos côncavos */}
      {[
        [15, 15],
        [205, 15],
        [15, 325],
        [205, 325]
      ].map(([cx, cy], idx) => (
        <g key={idx}>
          <circle
            cx={cx}
            cy={cy}
            r="3.8"
            fill={isSilver ? '#1e293b' : '#452806'}
            fillOpacity="0.85"
          />
          <circle
            cx={cx}
            cy={cy}
            r="2.6"
            fill={hovered ? elementColor : isSilver ? '#f8fafc' : '#fff3c4'}
            stroke={isSilver ? '#475569' : '#8a5e16'}
            strokeWidth="0.9"
          />
          <circle cx={cx - 0.7} cy={cy - 0.7} r="0.85" fill="#ffffff" fillOpacity="0.9" />
        </g>
      ))}

      {/* 6. Losangos facetados 3D no topo e na base */}
      <polygon
        points="110,0.5 117.5,5 110,9.5 102.5,5"
        fill={isSilver ? '#f8fafc' : '#fff3c4'}
        stroke={isSilver ? '#334155' : '#6b440d'}
        strokeWidth="1"
      />
      <polygon
        points="110,1.5 114,5 110,5 106,5"
        fill="#ffffff"
        fillOpacity="0.85"
      />
      <polygon
        points="110,330.5 117.5,335 110,339.5 102.5,335"
        fill={isSilver ? '#f8fafc' : '#fff3c4'}
        stroke={isSilver ? '#334155' : '#6b440d'}
        strokeWidth="1"
      />
      <polygon
        points="110,331.5 114,335 110,335 106,335"
        fill="#ffffff"
        fillOpacity="0.85"
      />
    </svg>
  );
}

function getCardAnimLevel(rarity: 4 | 5, tier: string): 0 | 1 | 2 | 3 | 4 {
  const isSS = tier === 'SS' || tier === 'S+';
  const isHigh = tier === 'S' || tier === 'A+';
  const isMid = tier === 'A' || tier === 'B';
  if (rarity === 5) {
    if (isSS) return 4; // 5★ SS: espetáculo máximo (Aura + Cutscene + TCG + Foil + Borda Épica)
    if (isHigh) return 3; // 5★ S/A+: Aura + Cutscene + TCG + Flash
    if (isMid) return 2; // 5★ A/B: TCG/Foil suave sem aura pesada
    return 1; // 5★ C/—: apenas zoom/brilho sutil
  }
  // Personagem 4★ (Prata)
  if (isSS) return 3; // 4★ SS: Aura prata + TCG + Flash
  if (isHigh) return 2; // 4★ S/A+: TCG/Foil prata suave
  if (isMid) return 1; // 4★ A/B: apenas leve respiração
  return 0; // 4★ C/—: ZERO animação (simples/estático)
}

export function ShowcaseView({
  characters,
  selectedCharId,
  nickname,
  uid,
  mode,
  onChangeMode,
  onSelectChar,
  onHoverChar,
  goals,
  theme,
  onOpenThemeStudio,
  onNavigateTab
}: ShowcaseViewProps) {
  const [imgZoomOpen, setImgZoomOpen] = useState(false);
  const [elementFilter, setElementFilter] = useState<ElementType | 'ALL'>('ALL');
  const [rarityFilter, setRarityFilter] = useState<'ALL' | 5 | 4>('ALL');
  const [cardAnimMode, setCardAnimMode] = useState<'tcg' | 'motion'>('tcg');
  const [hoveredCharId, setHoveredCharId] = useState<string | null>(null);
  const [cutsceneDoneForId, setCutsceneDoneForId] = useState<string | null>(null);
  const [galleryReady, setGalleryReady] = useState(true);
  const [burstUrls, setBurstUrls] = useState<Record<string, string | null>>({});
  const [burstFailed, setBurstFailed] = useState<Record<string, boolean>>({});
  const hoverDelayRef = useRef<number | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false
  });

  const cancelHoverDelay = () => {
    if (hoverDelayRef.current !== null) {
      window.clearTimeout(hoverDelayRef.current);
      hoverDelayRef.current = null;
    }
  };

  useEffect(() => {
    return () => cancelHoverDelay();
  }, []);

  // No hover dos 5★, a cutscene do Supremo toca 1 vez (~2.8s) e transita automaticamente para o TCG Animado
  useEffect(() => {
    if (!hoveredCharId) {
      setCutsceneDoneForId(null);
      return;
    }
    setCutsceneDoneForId(null);
    const timer = window.setTimeout(() => {
      setCutsceneDoneForId(hoveredCharId);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [hoveredCharId]);

  useEffect(() => {
    return () => {
      onHoverChar?.(null);
    };
  }, [onHoverChar]);

  useEffect(() => {
    if (mode !== 'gallery') {
      onHoverChar?.(null);
      return;
    }
    setGalleryReady(true);
  }, [mode, characters.length, onHoverChar]);

  const evalById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateBuild>>();
    for (const ch of characters) {
      map.set(ch.id, evaluateBuild(ch));
    }
    return map;
  }, [characters]);

  const handleCardHover = (ch: CharacterBuild) => {
    setHoveredCharId(ch.id);
    onHoverChar?.(ch);
    playChime('hover');

    // Sempre pré-carrega TCG Dynamic Skin (para 4★ e para fase Motion após cutscene dos 5★)
    const tcgKey = `tcg:${ch.id}`;
    if (burstUrls[tcgKey] === undefined) {
      void fetchBurstMedia(ch.name, 'tcg').then((url) => {
        setBurstUrls((prev) => ({ ...prev, [tcgKey]: url }));
      });
    }

    // Para 5★, busca também a cutscene do Supremo (toca 1x antes do TCG Animado)
    const cutKey = `cutscene:${ch.id}`;
    if (
      ch.rarity === 5 &&
      !theme.customUltimates?.[ch.id] &&
      burstUrls[cutKey] === undefined
    ) {
      void fetchBurstMedia(ch.name, 'cutscene').then((url) => {
        setBurstUrls((prev) => ({ ...prev, [cutKey]: url }));
      });
    }
  };

  if (characters.length === 0) {
    return (
      <div className="nexus-celestial-card rounded-2xl p-8 text-center text-sm text-slate-300">
        Nenhum personagem real carregado. Use o botão verde de sincronização no topo para buscar seu UID.
      </div>
    );
  }

  // MODO 1: GALERIA DE CARDS COLECIONÁVEIS (5★ Dourado + Ultimate / 4★ Prata + Flutuação)
  if (mode === 'gallery') {
    const filtered = characters.filter((c) => {
      if (elementFilter !== 'ALL' && c.element !== elementFilter) return false;
      if (rarityFilter !== 'ALL' && c.rarity !== rarityFilter) return false;
      return true;
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              <span className="mr-2 text-amber-300">✦</span>
              Galeria de Personagens ({filtered.length})
            </h2>
            <p className="text-xs text-slate-400">
              5★ em <strong>Dourado</strong> com cutscene de Ultimate no hover · 4★ em{' '}
              <strong>Prata</strong> com efeito flutuante. Clique para abrir a ficha e Build Ideal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="mr-1 flex rounded-full border border-white/15 bg-black/30 p-0.5 text-[11px]">
              {(
                [
                  { key: 'tcg', label: 'TCG' },
                  { key: 'motion', label: 'Motion' }
                ] as const
              ).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setCardAnimMode(m.key)}
                  className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
                    cardAnimMode === m.key
                      ? 'bg-[#F3EFE7] text-[#050811]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="mr-1 flex rounded-full border border-white/15 bg-black/30 p-0.5 text-[11px]">
              {(['ALL', 5, 4] as const).map((r) => (
                <button
                  key={String(r)}
                  type="button"
                  onClick={() => setRarityFilter(r)}
                  className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
                    rarityFilter === r
                      ? r === 4
                        ? 'bg-slate-200 text-slate-900'
                        : 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {r === 'ALL' ? 'Todos' : `${r}★`}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setElementFilter('ALL')}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                elementFilter === 'ALL'
                  ? 'border-amber-300 bg-amber-400/15 text-amber-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              Todos
            </button>
            {(Object.keys(ELEMENT_THEME) as ElementType[]).map((el) => (
              <button
                key={el}
                type="button"
                onClick={() => setElementFilter(el)}
                className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  elementFilter === el
                    ? ELEMENT_THEME[el].badgeClass
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                <ElementIcon element={el} className="h-3.5 w-3.5" color={ELEMENT_THEME[el].color} />
                {el}
              </button>
            ))}
          </div>
        </div>

        {!galleryReady ? (
          <div className="nexus-celestial-card flex flex-col items-center justify-center rounded-2xl py-16 text-center">
            <Sparkles className="mb-3 h-7 w-7 animate-spin text-amber-300" />
            <div className="font-display text-base font-bold text-white">
              Carregando Galeria...
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Preparando os {filtered.length} cards colecionáveis da sua conta
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filtered.map((ch) => {
              const el = ELEMENT_THEME[ch.element];
              const evalData = evalById.get(ch.id) || evaluateBuild(ch);
              const animLevel = getCardAnimLevel(ch.rarity, evalData.tier);
              const customPhoto = theme.customPhotos[ch.id];
              const cardImage = customPhoto?.url || ch.splashUrl;
              const isHovered = hoveredCharId === ch.id;
              const isSilver = ch.rarity === 4;
              const safeId = ch.id.replace(/[^a-zA-Z0-9_-]/g, '');

              const cutKey = `cutscene:${ch.id}`;
              const tcgKey = `tcg:${ch.id}`;
              const cutsceneUrl =
                ch.rarity === 5 && animLevel >= 3
                  ? theme.customUltimates?.[ch.id] || burstUrls[cutKey] || null
                  : null;
              const tcgUrl = animLevel >= 2 ? burstUrls[tcgKey] || null : null;

              const playingCutsceneOnce =
                isHovered &&
                animLevel >= 3 &&
                ch.rarity === 5 &&
                cutsceneDoneForId !== ch.id &&
                Boolean(cutsceneUrl) &&
                !burstFailed[cutKey];

              const activeMediaKey = playingCutsceneOnce ? cutKey : tcgKey;
              const ultimateUrl = playingCutsceneOnce ? cutsceneUrl : tcgUrl;
              const showUltimateVideo =
                cardAnimMode === 'tcg' &&
                isHovered &&
                animLevel >= 2 &&
                Boolean(ultimateUrl) &&
                !burstFailed[activeMediaKey];
              const isVideoFile =
                Boolean(ultimateUrl) && /\.(mp4|webm)(\?|$)|^data:video\//i.test(ultimateUrl || '');

              const cleanWeaponLabel =
                ch.weapon.name && ch.weapon.name !== 'Arma Equipada'
                  ? ch.weapon.name
                  : `${ch.element} · ${ch.rarity}★`;

              const isSS = evalData.tier === 'SS' || evalData.tier === 'S+';
              const auraTierClass =
                ch.rarity === 5
                  ? isSS
                    ? 'nx-aura-5-ss'
                    : 'nx-aura-5'
                  : isSS
                    ? 'nx-aura-4-ss'
                    : 'nx-aura-4';

              return (
                <div
                  key={ch.id}
                  data-element={ch.element}
                  className={`nx-gold-card-wrap group ${auraTierClass}`}
                  onMouseEnter={() => {
                    // Debounce de 420ms no PC: ao subir/descer rápido, nunca dispara nem troca o cenário!
                    cancelHoverDelay();
                    hoverDelayRef.current = window.setTimeout(() => {
                      handleCardHover(ch);
                    }, 420);
                  }}
                  onMouseLeave={() => {
                    cancelHoverDelay();
                    setHoveredCharId((curr) => (curr === ch.id ? null : curr));
                    onHoverChar?.(null);
                  }}
                >
                  {/* Aura Elemental GPU WebGL calibrada por Raridade × Tier (4★ → 4★ SS → 5★ → 5★ SS Mítico!) */}
                  {isHovered && (
                    <CardElementAura
                      element={ch.element}
                      power={
                        ch.rarity === 5
                          ? isSS
                            ? 4
                            : evalData.tier === 'S' || evalData.tier === 'A+'
                              ? 3
                              : 2
                          : isSS
                            ? 2
                            : 1
                      }
                    />
                  )}

                  <button
                    type="button"
                    data-element={ch.element}
                    data-rarity={ch.rarity}
                    onClick={() => {
                      cancelHoverDelay();
                      if (hoveredCharId !== ch.id) {
                        handleCardHover(ch);
                        return;
                      }
                      playChime('element');
                      onHoverChar?.(null);
                      onSelectChar(ch.id);
                      onChangeMode('detail');
                    }}
                    className="nx-concave-card relative flex w-full flex-col overflow-hidden text-center"
                  >
                    {/* Moldura Metálica 3D: Dourada 5★ / Prata 4★ */}
                    <ConcaveRarityFrame
                      hovered={isHovered}
                      elementColor={el.color}
                      rarity={ch.rarity}
                      idSuffix={safeId}
                    />

                    {/* Flash único de transição no hover */}
                    {isHovered && animLevel >= 2 && (
                      <div
                        key={
                          ch.rarity === 5
                            ? playingCutsceneOnce
                              ? 'flash-to-cutscene'
                              : 'flash-to-tcg'
                            : 'flash-4star-to-tcg'
                        }
                        className="nx-transition-flash"
                      />
                    )}

                    <div className="relative aspect-[3/4.3] w-full overflow-hidden">
                      <div
                        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                        style={{
                          opacity:
                            isHovered && animLevel >= 1
                              ? animLevel >= 3
                                ? 0.92
                                : 0.62
                              : 0.32,
                          background: `radial-gradient(circle at 50% 30%, ${el.glow}, transparent 75%)`
                        }}
                      />

                      {/* Arte base com loading="eager" para NUNCA ficar recarregando ao subir e descer rápido! */}
                      <img
                        src={cardImage}
                        alt={ch.name}
                        loading="eager"
                        decoding="async"
                        className={`h-full w-full object-cover object-[50%_15%] transition duration-300 ${
                          isHovered && animLevel >= 1 && !showUltimateVideo
                            ? animLevel >= 2
                              ? 'nx-tcg-breathe brightness-110'
                              : 'scale-[1.06] brightness-105'
                            : 'scale-[1.03]'
                        }`}
                        onError={(e) => {
                          e.currentTarget.src = ch.avatarUrl;
                        }}
                      />

                      {/* Fallback TCG Holográfico 2.0: apenas para animLevel >= 2 (Tier médio/alto/épico) */}
                      {isHovered && animLevel >= 2 && !(showUltimateVideo && ultimateUrl) && (
                        <div className="nx-tcg-holo-foil" />
                      )}

                      {/* Hover 5★: Cutscene 1x → TCG Animado | Hover 4★: TCG Animado (sem selo de texto em cima) */}
                      {showUltimateVideo && ultimateUrl && (
                        <div className="nx-ultimate-video absolute inset-0 z-[6] bg-black/85">
                          {isVideoFile ? (
                            <video
                              src={ultimateUrl}
                              autoPlay
                              loop={!playingCutsceneOnce}
                              muted
                              playsInline
                              className="h-full w-full object-cover object-center"
                              onError={() =>
                                setBurstFailed((prev) => ({ ...prev, [activeMediaKey]: true }))
                              }
                            />
                          ) : (
                            <img
                              src={ultimateUrl}
                              alt={
                                playingCutsceneOnce
                                  ? `Ultimate de ${ch.name}`
                                  : `Carta TCG Dinâmica de ${ch.name}`
                              }
                              className={`h-full w-full ${
                                playingCutsceneOnce
                                  ? 'scale-[1.22] object-cover object-center'
                                  : 'scale-[1.03] object-cover object-[50%_12%]'
                              }`}
                              onError={() =>
                                setBurstFailed((prev) => ({ ...prev, [activeMediaKey]: true }))
                              }
                            />
                          )}
                        </div>
                      )}

                      <div
                        className={`nx-card-bottom-fade absolute inset-x-0 bottom-0 z-[7] h-24 bg-gradient-to-t ${
                          isSilver
                            ? 'from-[#161c28] via-[#0e131e]/75 to-transparent'
                            : 'from-[#130f09] via-[#0d101b]/75 to-transparent'
                        }`}
                      />

                      {/* Badges topo com folga confortável da moldura (sem grudar nos cantos!) */}
                      <span
                        className={`nx-keep-dark-text absolute right-4 top-4 z-10 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold shadow ${
                          isSilver
                            ? 'border-slate-300/70 bg-gradient-to-b from-slate-400/40 to-slate-950/90 text-slate-100'
                            : 'border-amber-300/65 bg-gradient-to-b from-amber-500/35 to-black/85 text-amber-100'
                        }`}
                      >
                        C{ch.constellation}
                      </span>
                      <span
                        className={`nx-keep-dark-text absolute left-4 top-4 z-10 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                          isSilver
                            ? 'border-slate-300/45 bg-slate-950/85 text-slate-100'
                            : 'border-amber-200/40 bg-black/80 text-amber-50'
                        }`}
                      >
                        Nv.{ch.level}
                      </span>

                      {/* Dica discreta quando o card está ativo/animando (toque novamente para abrir a ficha) */}
                      {isHovered && (
                        <span className="nx-keep-dark-text pointer-events-none absolute bottom-11 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/45 bg-black/75 px-2.5 py-0.5 text-[9px] font-bold tracking-wide text-amber-100 backdrop-blur-sm">
                          Toque novamente · Ficha →
                        </span>
                      )}

                      {/* Emblema Central com Ícone Oficial do Elemento (Prata nos 4★ / Dourado nos 5★) */}
                      <div
                        className={`absolute bottom-2 left-1/2 z-10 flex h-8 w-8 -translate-x-1/2 rotate-45 items-center justify-center rounded-md border-2 shadow-lg ${
                          isSilver
                            ? 'bg-gradient-to-br from-[#2a3345] via-[#131823] to-[#262f40]'
                            : 'bg-gradient-to-br from-[#2b200e] via-[#131724] to-[#2b200e]'
                        }`}
                        style={{
                          borderColor: isHovered
                            ? el.color
                            : isSilver
                              ? '#cbd5e1'
                              : '#e2be6c',
                          boxShadow: isHovered
                            ? `0 0 14px ${el.color}`
                            : '0 4px 10px rgba(0,0,0,0.6)'
                        }}
                      >
                        <span className="-rotate-45 flex items-center justify-center">
                          <ElementIcon element={ch.element} className="h-4 w-4" color={el.color} />
                        </span>
                      </div>
                    </div>

                    {/* Placa Inferior com folga nos cantos côncavos (Prata nos 4★ / Dourado nos 5★) */}
                    <div
                      className={`nx-card-plate relative px-4 pb-4 pt-2 ${
                        isSilver
                          ? 'bg-gradient-to-b from-[#1a2130]/95 via-[#131824]/98 to-[#1f2838]/95'
                          : 'bg-gradient-to-b from-[#1a140b]/95 via-[#13100a]/98 to-[#22190c]/95'
                      }`}
                    >
                      <div
                        className={`mx-auto mb-1.5 h-[1px] w-4/5 bg-gradient-to-r from-transparent to-transparent ${
                          isSilver ? 'via-slate-300/60' : 'via-amber-300/60'
                        }`}
                      />
                      <h3
                        className={`truncate font-display text-sm font-bold tracking-wide ${
                          isHovered
                            ? 'nx-el-text'
                            : isSilver
                              ? 'text-slate-100'
                              : 'text-amber-50'
                        }`}
                      >
                        {ch.name}
                      </h3>
                      <div
                        className={`nx-plate-sub mt-0.5 truncate text-[11px] ${
                          isSilver ? 'text-slate-300/75' : 'text-amber-200/70'
                        }`}
                      >
                        {ch.region} · {cleanWeaponLabel}
                      </div>
                      <div
                        className={`mt-2 flex items-center justify-between gap-1 border-t px-2.5 pt-2 font-mono text-[11px] ${
                          isSilver ? 'border-slate-300/20' : 'border-amber-300/20'
                        }`}
                      >
                        <span
                          className={`nx-plate-stat truncate ${
                            isSilver ? 'text-slate-200/85' : 'text-amber-100/85'
                          }`}
                        >
                          {ch.stats
                            ? `${ch.stats.critRate}/${ch.stats.critDmg}`
                            : `${ch.element} · R${ch.weapon.refinement}`}
                        </span>
                        {evalData.idealScore > 0 ? (
                          <span
                            className={`relative inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-extrabold leading-none ${
                              evalData.tier === 'SS' || evalData.tier === 'S+'
                                ? 'nx-seal-ss bg-amber-400/20 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                                : evalData.tier === 'S'
                                  ? 'nx-seal-s bg-amber-500/15 text-amber-200'
                                  : evalData.tier === 'A+'
                                    ? 'nx-seal-aplus bg-purple-500/15 text-purple-200'
                                    : evalData.tier === 'A'
                                      ? 'nx-seal-a bg-emerald-500/15 text-emerald-200'
                                      : evalData.tier === 'B'
                                        ? 'nx-seal-b bg-orange-500/15 text-orange-200'
                                        : 'nx-seal-c bg-slate-500/15 text-slate-200'
                            }`}
                          >
                            <span>{evalData.tier}</span>
                            <span className="opacity-85">{evalData.idealScore}%</span>
                          </span>
                        ) : (
                          <span className="nx-plate-score shrink-0 font-bold text-slate-300">
                            Nv.{ch.level}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // MODO 2: FICHA DETALHADA DO PERSONAGEM (Build Ideal + Enka/Akasha)
  const activeChar =
    characters.find((c) => c.id === selectedCharId) || characters[0];
  const evaluation = evaluateBuild(activeChar);

  const goal = goals.find(
    (g) =>
      g.characterId.toLowerCase() === activeChar.id.toLowerCase() ||
      g.characterName.toLowerCase() === activeChar.name.toLowerCase()
  );

  const targetConst = goal ? goal.targetConstellation : activeChar.constellation;
  const missingConsts = Math.max(0, targetConst - activeChar.constellation);
  const hasTargetWeapon = goal
    ? !goal.wantSignatureWeapon ||
      activeChar.weapon.name
        .toLowerCase()
        .includes(goal.targetWeapon.toLowerCase().split(' ')[0])
    : true;
  const estWishesNeeded = missingConsts * 90 + (hasTargetWeapon ? 0 : 65);
  const totalSteps = Math.max(1, targetConst + (goal?.wantSignatureWeapon ? 1 : 0));
  const doneSteps =
    Math.min(activeChar.constellation, targetConst) +
    (goal?.wantSignatureWeapon && hasTargetWeapon ? 1 : 0);
  const goalProgressPct = goal
    ? Math.min(100, Math.round((doneSteps / totalSteps) * 100))
    : 100;

  const customPhoto = theme.customPhotos[activeChar.id];
  const heroImageUrl = customPhoto?.url || activeChar.splashUrl;

  return (
    <div className="nx-card-zoom-enter space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChangeMode('gallery')}
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:border-amber-300/50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para Galeria
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('gallery')}
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-200"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          Todos os {characters.length} cards
        </button>
      </div>

      {/* Faixa rápida de troca — arrastável com o mouse no PC e com o dedo no mobile! */}
      <div className="relative">
        <div
          ref={stripRef}
          onMouseDown={(e) => {
            const el = stripRef.current;
            if (!el) return;
            dragStateRef.current = {
              active: true,
              startX: e.pageX - el.offsetLeft,
              scrollLeft: el.scrollLeft,
              moved: false
            };
          }}
          onMouseMove={(e) => {
            const el = stripRef.current;
            if (!el || !dragStateRef.current.active) return;
            const x = e.pageX - el.offsetLeft;
            const walk = x - dragStateRef.current.startX;
            if (Math.abs(walk) > 5) dragStateRef.current.moved = true;
            el.scrollLeft = dragStateRef.current.scrollLeft - walk;
          }}
          onMouseUp={() => {
            dragStateRef.current.active = false;
          }}
          onMouseLeave={() => {
            dragStateRef.current.active = false;
          }}
          onWheel={(e) => {
            const el = stripRef.current;
            if (!el || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
            el.scrollLeft += e.deltaY;
          }}
          className="flex cursor-grab select-none items-center gap-2 overflow-x-auto pb-1 pr-10 active:cursor-grabbing"
        >
          {characters.map((ch) => {
            const active = ch.id === activeChar.id;
            const chEl = ELEMENT_THEME[ch.element];
            return (
              <button
                key={ch.id}
                type="button"
                data-element={ch.element}
                onClick={() => {
                  if (dragStateRef.current.moved) return;
                  playChime('element');
                  onSelectChar(ch.id);
                }}
                className={`nexus-glass-soft flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition ${
                  active
                    ? 'nx-el-frame border-transparent bg-white/10'
                    : 'border-white/10 hover:border-white/25'
                }`}
              >
                <img
                  src={ch.avatarUrl}
                  alt={ch.name}
                  className="h-7 w-7 rounded-full border object-cover"
                  style={{ borderColor: chEl.color }}
                />
                <span
                  className={`text-xs font-semibold ${
                    active ? 'nx-el-text' : 'text-white'
                  }`}
                >
                  {ch.name}
                </span>
              </button>
            );
          })}
        </div>
        <div className="nx-strip-fade pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#060a15] to-transparent" />
      </div>

      {/* Card Panorâmico Interativo Unificado (Enka + Build Ideal) */}
      <BuildCardStudio
        character={activeChar}
        nickname={nickname}
        uid={uid}
        evaluation={evaluation}
        customPhoto={customPhoto}
        onZoom={() => setImgZoomOpen(true)}
        onOpenThemeStudio={onOpenThemeStudio}
        onNavigateRankings={() => onNavigateTab('rankings')}
      />

      {/* Meta do Personagem */}
      <section className="nexus-glass rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Target className="h-4 w-4 text-amber-300" />
            Meta do Personagem — {activeChar.name}
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab('goals')}
            className="text-xs font-medium text-amber-300 hover:underline"
          >
            Gerenciar Metas →
          </button>
        </div>

        {goal ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="text-slate-300">
                  Atual:{' '}
                  <strong className="text-white">
                    C{activeChar.constellation} · {activeChar.weapon.name}
                  </strong>
                </span>
                <span className="text-amber-300">
                  → Meta:{' '}
                  <strong>
                    C{goal.targetConstellation}
                    {goal.wantSignatureWeapon ? ` + ${goal.targetWeapon}` : ''}
                  </strong>
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${goalProgressPct}%`,
                    background: 'linear-gradient(90deg, var(--nx-accent), #34d399)'
                  }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="text-slate-400">
                  {estWishesNeeded === 0
                    ? 'Objetivo concluído!'
                    : `Estimativa: ~${estWishesNeeded} tiros`}
                </span>
                <strong className="font-mono text-emerald-300">
                  {goalProgressPct}%
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:col-span-6">
              {goal.materials.slice(0, 4).map((mat) => {
                const complete = mat.have >= mat.need;
                return (
                  <div
                    key={mat.id}
                    className={`flex flex-col items-center justify-center rounded-xl border p-2 text-center ${
                      complete
                        ? 'border-emerald-400/40 bg-emerald-500/10'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <span className="line-clamp-1 text-[10px] text-slate-300">
                      {mat.name}
                    </span>
                    <span
                      className={`mt-1 flex items-center gap-0.5 font-mono text-xs font-bold ${
                        complete ? 'text-emerald-300' : 'text-amber-200'
                      }`}
                    >
                      {complete && <CheckCircle2 className="h-3 w-3" />}
                      {mat.have}/{mat.need}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-amber-300/20 bg-black/20 px-4 py-3">
            <p className="text-xs text-slate-400">
              Nenhuma meta definida para {activeChar.name}.
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('goals')}
              className="rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
            >
              Definir Meta Agora
            </button>
          </div>
        )}
      </section>

      {imgZoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setImgZoomOpen(false)}
        >
          <div className="relative max-h-[85vh] max-w-2xl overflow-hidden rounded-2xl border border-white/20 bg-slate-950 p-2">
            <img
              src={heroImageUrl}
              alt={activeChar.name}
              className="max-h-[80vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
