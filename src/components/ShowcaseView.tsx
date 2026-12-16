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

/** Moldura Metálica (Dourada para 5★, Prata para 4★) com Cantos Curvados Para Dentro */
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
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="22%" stopColor="#e2e8f0" />
            <stop offset="50%" stopColor="#ffffff" />
            <stop offset="75%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        ) : (
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8a5e16" />
            <stop offset="22%" stopColor="#f7df96" />
            <stop offset="50%" stopColor="#fff5cc" />
            <stop offset="75%" stopColor="#d49f35" />
            <stop offset="100%" stopColor="#7a5212" />
          </linearGradient>
        )}
      </defs>

      {/* Borda externa metálica espessa seguindo os cantos curvados para dentro */}
      <path
        d="M 15 2 L 205 2 A 13 13 0 0 0 218 15 L 218 325 A 13 13 0 0 0 205 338 L 15 338 A 13 13 0 0 0 2 325 L 2 15 A 13 13 0 0 0 15 2 Z"
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth={hovered ? 4.4 : 3.4}
        vectorEffect="non-scaling-stroke"
      />

      {/* Filete interno duplo metálico */}
      <path
        d="M 19 7 L 201 7 A 12 12 0 0 0 213 19 L 213 321 A 12 12 0 0 0 201 333 L 19 333 A 12 12 0 0 0 7 321 L 7 19 A 12 12 0 0 0 19 7 Z"
        fill="none"
        stroke={
          hovered
            ? elementColor
            : isSilver
              ? 'rgba(226, 232, 240, 0.56)'
              : 'rgba(247, 223, 150, 0.56)'
        }
        strokeWidth="1.2"
        strokeOpacity={hovered ? 0.92 : 0.72}
        vectorEffect="non-scaling-stroke"
      />

      {/* Ornamentos nos 4 cantos curvados */}
      {[
        [15, 15],
        [205, 15],
        [15, 325],
        [205, 325]
      ].map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r="2.6"
          fill={isSilver ? '#f8fafc' : '#fff3c4'}
          stroke={isSilver ? '#475569' : '#8a5e16'}
          strokeWidth="0.9"
        />
      ))}

      {/* Losango central no topo e na base */}
      <polygon
        points="110,1 116,5 110,9 104,5"
        fill={isSilver ? '#f8fafc' : '#fff3c4'}
        stroke={isSilver ? '#475569' : '#8a5e16'}
        strokeWidth="0.8"
      />
      <polygon
        points="110,331 116,335 110,339 104,335"
        fill={isSilver ? '#f8fafc' : '#fff3c4'}
        stroke={isSilver ? '#475569' : '#8a5e16'}
        strokeWidth="0.8"
      />
    </svg>
  );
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
  const [hoveredCharId, setHoveredCharId] = useState<string | null>(null);
  const [cutsceneDoneForId, setCutsceneDoneForId] = useState<string | null>(null);
  const [galleryReady, setGalleryReady] = useState(false);
  const [burstUrls, setBurstUrls] = useState<Record<string, string | null>>({});
  const [burstFailed, setBurstFailed] = useState<Record<string, boolean>>({});
  const hoverDelayRef = useRef<number | null>(null);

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
    }, 2800);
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
    setGalleryReady(false);
    const t = window.setTimeout(() => setGalleryReady(true), 160);
    return () => window.clearTimeout(t);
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
              const customPhoto = theme.customPhotos[ch.id];
              const cardImage = customPhoto?.url || ch.splashUrl;
              const isHovered = hoveredCharId === ch.id;
              const isSilver = ch.rarity === 4;
              const safeId = ch.id.replace(/[^a-zA-Z0-9_-]/g, '');

              const cutKey = `cutscene:${ch.id}`;
              const tcgKey = `tcg:${ch.id}`;
              const cutsceneUrl =
                ch.rarity === 5
                  ? theme.customUltimates?.[ch.id] || burstUrls[cutKey] || null
                  : null;
              const tcgUrl = burstUrls[tcgKey] || null;

              const playingCutsceneOnce =
                isHovered &&
                ch.rarity === 5 &&
                cutsceneDoneForId !== ch.id &&
                Boolean(cutsceneUrl) &&
                !burstFailed[cutKey];

              const activeMediaKey = playingCutsceneOnce ? cutKey : tcgKey;
              const ultimateUrl = playingCutsceneOnce ? cutsceneUrl : tcgUrl;
              const showUltimateVideo =
                isHovered && Boolean(ultimateUrl) && !burstFailed[activeMediaKey];
              const isVideoFile =
                Boolean(ultimateUrl) && /\.(mp4|webm)(\?|$)|^data:video\//i.test(ultimateUrl || '');

              const cleanWeaponLabel =
                ch.weapon.name && ch.weapon.name !== 'Arma Equipada'
                  ? ch.weapon.name
                  : `${ch.element} · ${ch.rarity}★`;

              return (
                <div
                  key={ch.id}
                  data-element={ch.element}
                  className="nx-gold-card-wrap group"
                  onMouseEnter={() => {
                    // Debounce de 220ms no PC: evita carregar/disparar cartas ao subir e descer a página rápido!
                    cancelHoverDelay();
                    hoverDelayRef.current = window.setTimeout(() => {
                      handleCardHover(ch);
                    }, 220);
                  }}
                  onMouseLeave={() => {
                    cancelHoverDelay();
                    setHoveredCharId((curr) => (curr === ch.id ? null : curr));
                    onHoverChar?.(null);
                  }}
                >
                  {/* Aura Elemental GPU WebGL SDF Côncava + Vetores Orgânicos (zero quadrado!) */}
                  {isHovered && <CardElementAura element={ch.element} />}

                  <button
                    type="button"
                    data-element={ch.element}
                    data-rarity={ch.rarity}
                    onClick={() => {
                      cancelHoverDelay();
                      // Mobile & PC: 1º clique/toque quando não está animando ativa toda a animação (Cutscene → TCG);
                      // 2º clique/toque (ou clique quando já está animando no hover) abre a Ficha!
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
                    {/* Moldura Metálica Côncava: Dourada 5★ / Prata 4★ */}
                    <ConcaveRarityFrame
                      hovered={isHovered}
                      elementColor={el.color}
                      rarity={ch.rarity}
                      idSuffix={safeId}
                    />

                    {/* Flash único de transição (esq -> dir): 1x nos 4★ (Foto -> TCG) e 2x nos 5★ (Foto -> Cutscene -> TCG) */}
                    {isHovered && (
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

                    <div className="nx-img-skeleton relative aspect-[3/4.3] w-full overflow-hidden">
                      <div
                        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                        style={{
                          opacity: isHovered ? 0.92 : 0.36,
                          background: `radial-gradient(circle at 50% 30%, ${el.glow}, transparent 75%)`
                        }}
                      />

                      {/* Arte base com enquadramento portrait limpo (cabeça e tronco centralizados) */}
                      <img
                        src={cardImage}
                        alt={ch.name}
                        loading="lazy"
                        decoding="async"
                        className={`h-full w-full object-cover object-[50%_15%] transition duration-300 ${
                          isHovered && !showUltimateVideo
                            ? 'nx-tcg-breathe brightness-110'
                            : 'scale-[1.03]'
                        }`}
                        onError={(e) => {
                          e.currentTarget.src = ch.avatarUrl;
                        }}
                      />

                      {/* Fallback TCG Holográfico 2.0: brilho prismático local sempre ativo no hover quando não há vídeo/GIF */}
                      {isHovered && !(showUltimateVideo && ultimateUrl) && (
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
                                  ? 'object-cover object-center'
                                  : 'object-cover object-[50%_12%] scale-[1.02]'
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

                      {/* Badges topo (Prata nos 4★ / Dourado nos 5★) */}
                      <span
                        className={`nx-keep-dark-text absolute right-3.5 top-3.5 z-10 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold shadow ${
                          isSilver
                            ? 'border-slate-300/70 bg-gradient-to-b from-slate-400/40 to-slate-950/85 text-slate-100'
                            : 'border-amber-300/65 bg-gradient-to-b from-amber-500/35 to-black/80 text-amber-100'
                        }`}
                      >
                        C{ch.constellation}
                      </span>
                      <span
                        className={`nx-keep-dark-text absolute left-3.5 top-3.5 z-10 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          isSilver
                            ? 'border-slate-300/45 bg-slate-950/80 text-slate-100'
                            : 'border-amber-200/40 bg-black/75 text-amber-50'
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
                        <span
                          className="nx-plate-score shrink-0 font-bold"
                          style={{ color: evalData.idealScore > 0 ? evalData.tierColor : undefined }}
                        >
                          {evalData.idealScore > 0
                            ? `${evalData.tier} · ${evalData.idealScore}%`
                            : `Nv.${ch.level}`}
                        </span>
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

      {/* Faixa rápida de troca */}
      <div className="relative">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pr-10">
          {characters.map((ch) => {
            const active = ch.id === activeChar.id;
            const chEl = ELEMENT_THEME[ch.element];
            return (
              <button
                key={ch.id}
                type="button"
                data-element={ch.element}
                onClick={() => onSelectChar(ch.id)}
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
