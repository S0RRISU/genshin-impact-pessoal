'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Gem,
  Search,
  Sparkles,
  Swords,
  Target,
  Users
} from 'lucide-react';
import { ElementIcon } from '@/components/ElementIcon';
import { ELEMENT_THEME, enkaAsset } from '@/lib/assets';
import { getCharacterIdealBuild } from '@/lib/ideal-builds';
import yattaAvatarsRaw from '@/lib/enka-store/yatta-avatar-pt.json';
import yattaWeaponsRaw from '@/lib/enka-store/yatta-weapon-pt.json';
import yattaRelicsRaw from '@/lib/enka-store/yatta-reliquary-pt.json';
import type { GoalPresetPayload } from '@/components/GoalsView';
import type { CharacterBuild, ElementType, MainTab } from '@/types/nexus';

interface CatalogAvatar {
  id: string;
  name: string;
  rank: number;
  element: ElementType;
  avatarUrl: string;
  splashUrl: string;
  release: number;
  isNew?: boolean;
}

interface CatalogWeapon {
  id: string;
  name: string;
  rank: number;
  iconUrl: string;
  isNew?: boolean;
}

interface CatalogRelic {
  id: string;
  name: string;
  maxRarity: number;
  iconUrl: string;
  twoPc: string;
  fourPc: string;
  sortOrder: number;
  isNew?: boolean;
}

interface CharLore {
  title?: string;
  description?: string;
  weaponType?: string;
  splashUrl?: string;
  talents: Array<{ name: string; desc: string; icon?: string }>;
  passives?: Array<{ name: string; desc: string; icon?: string }>;
  constellations: Array<{ name: string; desc: string; icon?: string }>;
}

interface WeaponDetail {
  id: string;
  name: string;
  rarity: number;
  type: string;
  description: string;
  passiveName: string;
  passiveR1: string;
  passiveR5: string;
  refinements?: string[];
  baseAtkMin?: number;
  subStatLabel?: string;
}

const ELEMENT_MAP: Record<string, ElementType> = {
  Fire: 'Pyro',
  Water: 'Hydro',
  Ice: 'Cryo',
  Electric: 'Electro',
  Wind: 'Anemo',
  Rock: 'Geo',
  Grass: 'Dendro',
  Pyro: 'Pyro',
  Hydro: 'Hydro',
  Cryo: 'Cryo',
  Electro: 'Electro',
  Anemo: 'Anemo',
  Geo: 'Geo',
  Dendro: 'Dendro'
};

function toElement(raw?: string): ElementType {
  if (!raw) return 'Hydro';
  return ELEMENT_MAP[raw] || 'Hydro';
}

function avatarToSplash(avatarUrl: string): string {
  if (!avatarUrl) return '';
  if (avatarUrl.includes('UI_AvatarIcon_')) {
    return avatarUrl.replace('UI_AvatarIcon_', 'UI_Gacha_AvatarImg_');
  }
  return avatarUrl;
}

const LOCAL_AVATARS: CatalogAvatar[] = Object.values(
  (
    yattaAvatarsRaw as unknown as {
      data: {
        items: Record<
          string,
          { id: number; name: string; rank?: number; element?: string; icon: string; release?: number }
        >;
      };
    }
  ).data.items
)
  .filter((a) => a && a.name && a.icon)
  .map((a) => {
    const avatarUrl = enkaAsset(a.icon);
    return {
      id: String(a.id),
      name: a.name,
      rank: a.rank || 4,
      element: toElement(a.element),
      avatarUrl,
      splashUrl: avatarToSplash(avatarUrl),
      release: a.release || 0
    };
  });

const LOCAL_WEAPONS: CatalogWeapon[] = Object.values(
  (
    yattaWeaponsRaw as unknown as {
      data: { items: Record<string, { id: number; name: string; rank?: number; icon: string }> };
    }
  ).data.items
)
  .filter((w) => w && w.name && w.icon && (w.rank || 3) >= 4)
  .map((w) => ({
    id: String(w.id),
    name: w.name,
    rank: w.rank || 4,
    iconUrl: enkaAsset(w.icon)
  }));

const LOCAL_RELICS: CatalogRelic[] = (() => {
  const list = Object.values(
    (
      yattaRelicsRaw as unknown as {
        data: {
          items: Record<
            string,
            {
              id: number;
              name: string;
              levelList?: number[];
              affixList?: Record<string, string>;
              icon: string;
              sortOrder?: number;
            }
          >;
        };
      }
    ).data.items
  )
    .filter((r) => r && r.name && r.icon)
    .map((r) => {
      const affixes = Object.values(r.affixList || {});
      return {
        id: String(r.id),
        name: r.name,
        maxRarity: Math.max(...(r.levelList || [4])),
        iconUrl: enkaAsset(r.icon),
        twoPc: (affixes[0] || '').replace(/\\n/g, ' '),
        fourPc: (affixes[1] || '').replace(/\\n/g, ' '),
        sortOrder: r.sortOrder || 0
      };
    })
    .sort((a, b) => b.maxRarity - a.maxRarity || b.sortOrder - a.sortOrder);

  return list.map((item) => ({
    ...item,
    isNew: false
  }));
})();

const ALL_ELEMENTS: ElementType[] = ['Pyro', 'Hydro', 'Cryo', 'Electro', 'Anemo', 'Geo', 'Dendro'];

interface LibraryViewProps {
  ownedCharacters: CharacterBuild[];
  initialCharQuery?: string | null;
  onClearInitialChar?: () => void;
  initialWeaponQuery?: string | null;
  onClearInitialWeapon?: () => void;
  onOpenOwnedCharDetail: (charId: string) => void;
  onPlanGoal: (preset: GoalPresetPayload) => void;
  onNavigateTab: (tab: MainTab) => void;
}

export function LibraryView({
  ownedCharacters,
  initialCharQuery,
  onClearInitialChar,
  initialWeaponQuery,
  onClearInitialWeapon,
  onOpenOwnedCharDetail,
  onPlanGoal,
  onNavigateTab
}: LibraryViewProps) {
  const [subTab, setSubTab] = useState<'characters' | 'weapons' | 'artifacts'>('characters');
  const [search, setSearch] = useState('');
  const [elFilter, setElFilter] = useState<ElementType | 'all'>('all');
  const [rarityFilter, setRarityFilter] = useState<0 | 5 | 4>(0);
  const [ownedFilter, setOwnedFilter] = useState<'all' | 'owned' | 'missing'>('all');
  const [sortBy, setSortBy] = useState<'release' | 'rarity' | 'name' | 'owned'>('release');

  const [avatars, setAvatars] = useState<CatalogAvatar[]>(LOCAL_AVATARS);
  const [weapons, setWeapons] = useState<CatalogWeapon[]>(LOCAL_WEAPONS);
  const [relics, setRelics] = useState<CatalogRelic[]>(LOCAL_RELICS);

  const [selectedChar, setSelectedChar] = useState<CatalogAvatar | null>(null);
  const [lore, setLore] = useState<CharLore | null>(null);
  const [loadingLore, setLoadingLore] = useState(false);

  const [selectedWeapon, setSelectedWeapon] = useState<CatalogWeapon | null>(null);
  const [weaponDetail, setWeaponDetail] = useState<WeaponDetail | null>(null);
  const [loadingWeapon, setLoadingWeapon] = useState(false);
  const [weaponRefineIdx, setWeaponRefineIdx] = useState<number>(0);

  // Carrega catálogo ao vivo (/api/catalog) incluindo lançamentos Day-1 (Anastasya, Danica, Alyosha...)
  useEffect(() => {
    let active = true;
    fetch('/api/catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            avatars?: Array<{
              id: string;
              name: string;
              rank: number;
              element?: string;
              avatarUrl: string;
              release?: number;
              isNew?: boolean;
            }>;
            weapons?: CatalogWeapon[];
            relics?: CatalogRelic[];
          } | null
        ) => {
          if (!active || !data) return;
          if (Array.isArray(data.avatars) && data.avatars.length > 0) {
            const normalized: CatalogAvatar[] = data.avatars.map((a) => ({
              id: a.id,
              name: a.name,
              rank: a.rank || 4,
              element: toElement(a.element),
              avatarUrl: a.avatarUrl,
              splashUrl: avatarToSplash(a.avatarUrl),
              release: a.release || 0,
              isNew: Boolean(a.isNew)
            }));
            setAvatars(normalized);
          }
          if (Array.isArray(data.weapons) && data.weapons.length > 0) {
            setWeapons(data.weapons);
          }
          if (Array.isArray(data.relics) && data.relics.length > 0) {
            setRelics(data.relics);
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Quando clicado no Banner Atual da Home (ex.: Anastasya ou Danica), abre direto a ficha dela!
  useEffect(() => {
    if (!initialCharQuery) return;
    const q = initialCharQuery.trim().toLowerCase();
    const found = avatars.find(
      (a) => a.id === initialCharQuery || a.name.toLowerCase() === q
    );
    if (found) {
      setSubTab('characters');
      setSelectedWeapon(null);
      setSelectedChar(found);
      onClearInitialChar?.();
    }
  }, [initialCharQuery, avatars, onClearInitialChar]);

  // Quando clicado no Banner de Armas da Home, abre direto a ficha da arma!
  useEffect(() => {
    if (!initialWeaponQuery) return;
    const q = initialWeaponQuery.trim().toLowerCase();
    const found = weapons.find(
      (w) => w.id === initialWeaponQuery || w.name.toLowerCase() === q
    );
    if (found) {
      setSubTab('weapons');
      setSelectedChar(null);
      setSelectedWeapon(found);
      onClearInitialWeapon?.();
    }
  }, [initialWeaponQuery, weapons, onClearInitialWeapon]);

  // Busca talentos, passivas, constelações e arte completa (Yatta PT + fallback)
  useEffect(() => {
    if (!selectedChar) {
      setLore(null);
      return;
    }
    let active = true;
    setLoadingLore(true);
    setLore(null);
    fetch(
      `/api/char-lore?id=${encodeURIComponent(selectedChar.id)}&name=${encodeURIComponent(selectedChar.name)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CharLore | null) => {
        if (active) setLore(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingLore(false);
      });
    return () => {
      active = false;
    };
  }, [selectedChar]);

  // Busca detalhes completos da arma selecionada (passiva R1–R5, sub-stat, tipo e descrição)
  useEffect(() => {
    if (!selectedWeapon) {
      setWeaponDetail(null);
      return;
    }
    let active = true;
    setLoadingWeapon(true);
    setWeaponDetail(null);
    setWeaponRefineIdx(0);
    fetch(
      `/api/weapon-detail?id=${encodeURIComponent(selectedWeapon.id)}&name=${encodeURIComponent(selectedWeapon.name)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: WeaponDetail | null) => {
        if (active) setWeaponDetail(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingWeapon(false);
      });
    return () => {
      active = false;
    };
  }, [selectedWeapon]);

  const ownedById = useMemo(
    () => new Map(ownedCharacters.map((c) => [c.id, c])),
    [ownedCharacters]
  );
  const ownedByName = useMemo(
    () => new Map(ownedCharacters.map((c) => [c.name.toLowerCase(), c])),
    [ownedCharacters]
  );

  const findOwned = (a: CatalogAvatar) =>
    ownedById.get(a.id) || ownedByName.get(a.name.toLowerCase()) || null;

  const filteredAvatars = useMemo(() => {
    const q = search.trim().toLowerCase();
    return avatars
      .filter((a) => {
        if (q && !a.name.toLowerCase().includes(q)) return false;
        if (elFilter !== 'all' && a.element !== elFilter) return false;
        if (rarityFilter !== 0 && a.rank !== rarityFilter) return false;
        const isOwned = Boolean(findOwned(a));
        if (ownedFilter === 'owned' && !isOwned) return false;
        if (ownedFilter === 'missing' && isOwned) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name, 'pt-BR');
        if (sortBy === 'rarity') return b.rank - a.rank || (b.release || 0) - (a.release || 0);
        if (sortBy === 'owned') {
          const oa = findOwned(a) ? 1 : 0;
          const ob = findOwned(b) ? 1 : 0;
          return ob - oa || b.rank - a.rank || (b.release || 0) - (a.release || 0);
        }
        return (
          (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) ||
          (b.release || 0) - (a.release || 0) ||
          b.rank - a.rank ||
          a.name.localeCompare(b.name, 'pt-BR')
        );
      });
  }, [avatars, search, elFilter, rarityFilter, ownedFilter, sortBy, ownedById, ownedByName]);

  const ownedWeaponNames = useMemo(
    () =>
      new Set(
        ownedCharacters
          .map((c) => c.weapon?.name?.trim().toLowerCase())
          .filter((n): n is string => Boolean(n))
      ),
    [ownedCharacters]
  );

  const isWeaponOwned = (w: CatalogWeapon) =>
    ownedWeaponNames.has(w.name.trim().toLowerCase());

  // Armas com filtro Todos/Na Conta/Faltam + ordenação configurável (Lançamento, Raridade, Na Conta ou A-Z)
  const filteredWeapons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return weapons
      .filter((w) => {
        if (q && !w.name.toLowerCase().includes(q)) return false;
        if (rarityFilter !== 0 && w.rank !== rarityFilter) return false;
        const owned = isWeaponOwned(w);
        if (ownedFilter === 'owned' && !owned) return false;
        if (ownedFilter === 'missing' && owned) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name, 'pt-BR');
        if (sortBy === 'owned') {
          const oa = isWeaponOwned(a) ? 1 : 0;
          const ob = isWeaponOwned(b) ? 1 : 0;
          return ob - oa || b.rank - a.rank;
        }
        const seqA = Number(a.id) % 100 || 0;
        const seqB = Number(b.id) % 100 || 0;
        if (sortBy === 'rarity') return b.rank - a.rank || (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) || seqB - seqA;
        return (
          (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) ||
          b.rank - a.rank ||
          seqB - seqA ||
          Number(b.id) - Number(a.id)
        );
      });
  }, [weapons, search, rarityFilter, ownedFilter, sortBy, ownedWeaponNames]);

  const filteredRelics = useMemo(() => {
    const q = search.trim().toLowerCase();
    return relics.filter((r) => {
      if (rarityFilter !== 0 && r.maxRarity !== rarityFilter) return false;
      if (
        q &&
        !r.name.toLowerCase().includes(q) &&
        !r.twoPc.toLowerCase().includes(q) &&
        !r.fourPc.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [relics, search, rarityFilter]);

  // VISÃO DE DETALHE DA ARMA NA BIBLIOTECA
  if (selectedWeapon) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedWeapon(null)}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-xs font-semibold text-white transition hover:border-amber-300/60"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar à Biblioteca de Armas
        </button>

        <section className="nexus-celestial-card relative overflow-hidden rounded-2xl p-5 sm:p-7">
          <div
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              background:
                selectedWeapon.rank === 5
                  ? 'radial-gradient(ellipse at 76% 45%, rgba(245, 158, 11, 0.28), transparent 62%)'
                  : 'radial-gradient(ellipse at 76% 45%, rgba(168, 85, 247, 0.28), transparent 62%)'
            }}
          />
          <div className="relative z-10 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
            <div className="space-y-3 md:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-amber-300/35 bg-amber-400/10 px-3 py-1 font-mono text-xs font-bold text-amber-200">
                  {'★'.repeat(selectedWeapon.rank)}
                </span>
                {weaponDetail?.type && (
                  <span className="rounded-full border border-white/15 bg-black/30 px-3 py-1 text-xs font-semibold text-slate-200">
                    {weaponDetail.type}
                  </span>
                )}
                {weaponDetail?.subStatLabel && (
                  <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-xs font-bold text-sky-200">
                    Sub-status: {weaponDetail.subStatLabel}
                  </span>
                )}
              </div>

              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {weaponDetail?.name || selectedWeapon.name}
              </h1>

              {weaponDetail?.description && (
                <p className="text-xs leading-relaxed text-slate-300">{weaponDetail.description}</p>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onPlanGoal({
                      weaponName: weaponDetail?.name || selectedWeapon.name
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-400/10 px-4 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/20"
                >
                  <Target className="h-3.5 w-3.5" />
                  Definir Meta de Arma
                </button>
              </div>
            </div>

            <div className="flex h-52 items-center justify-center md:col-span-5">
              <img
                src={selectedWeapon.iconUrl}
                alt={selectedWeapon.name}
                className="h-full w-full object-contain drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)]"
              />
            </div>
          </div>
        </section>

        <section className="nexus-celestial-card rounded-2xl p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-amber-200">
              <Swords className="h-4 w-4" />
              Efeito Passivo {weaponDetail?.passiveName ? `· ${weaponDetail.passiveName}` : ''}
            </h2>
            {weaponDetail?.refinements && weaponDetail.refinements.length > 1 && (
              <div className="flex items-center gap-1 rounded-full border border-white/10 bg-black/30 p-1">
                {weaponDetail.refinements.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setWeaponRefineIdx(idx)}
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold transition ${
                      weaponRefineIdx === idx
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    R{idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>
          {loadingWeapon ? (
            <p className="text-xs text-slate-400">Carregando atributos e passiva da arma...</p>
          ) : weaponDetail?.refinements && weaponDetail.refinements.length > 0 ? (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-amber-300/35 bg-amber-400/10 p-4">
                <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Refinamento {weaponRefineIdx + 1} (R{weaponRefineIdx + 1})
                </div>
                <p className="text-xs leading-relaxed text-slate-200">
                  {weaponDetail.refinements[weaponRefineIdx] || weaponDetail.refinements[0]}
                </p>
              </div>
              {weaponDetail.refinements.length > 1 && (
                <div className="grid grid-cols-1 gap-2 pt-1 md:grid-cols-2 lg:grid-cols-5">
                  {weaponDetail.refinements.map((desc, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setWeaponRefineIdx(idx)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        weaponRefineIdx === idx
                          ? 'border-amber-300/60 bg-amber-400/10'
                          : 'border-white/10 bg-black/25 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="mb-1 font-mono text-[10px] font-extrabold text-amber-300">
                        R{idx + 1}
                      </div>
                      <p className="line-clamp-3 text-[10px] leading-relaxed text-slate-300">
                        {desc}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : weaponDetail?.passiveR1 ? (
            <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Refinamento 1 (R1)
              </div>
              <p className="text-xs leading-relaxed text-slate-200">{weaponDetail.passiveR1}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Sem efeito passivo registrado para esta arma.
            </p>
          )}
        </section>
      </div>
    );
  }

  // VISÃO DE DETALHE DO PERSONAGEM NA BIBLIOTECA (Arte Inteira + Talentos + Passivas + Constelações)
  if (selectedChar) {
    const el = ELEMENT_THEME[selectedChar.element];
    const owned = findOwned(selectedChar);
    const fullSplash =
      lore?.splashUrl ||
      owned?.splashUrl ||
      selectedChar.splashUrl ||
      selectedChar.avatarUrl;
    const talents =
      lore?.talents && lore.talents.length > 0
        ? lore.talents
        : owned?.talentDetails || [];
    const passives = lore?.passives || [];
    const constellations =
      lore?.constellations && lore.constellations.length > 0
        ? lore.constellations
        : owned?.constellationDetails?.map((c) => ({ name: c.name, desc: c.effect })) || [];

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedChar(null)}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-xs font-semibold text-white transition hover:border-amber-300/60"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar à Biblioteca
        </button>

        {/* Hero do Personagem na Biblioteca */}
        <section className="nexus-celestial-card relative overflow-hidden rounded-2xl p-5 sm:p-7">
          <div
            className="pointer-events-none absolute inset-0 opacity-85"
            style={{
              background: `radial-gradient(ellipse at 76% 42%, ${el.glow}, transparent 60%)`
            }}
          />
          <div className="relative z-10 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-6">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold"
                  style={{
                    borderColor: `${el.color}66`,
                    backgroundColor: `${el.color}1f`,
                    color: el.color
                  }}
                >
                  <ElementIcon element={selectedChar.element} className="h-3.5 w-3.5" color={el.color} />
                  {selectedChar.element}
                </span>
                <span className="rounded-full border border-amber-300/35 bg-amber-400/10 px-3 py-1 font-mono text-xs font-bold text-amber-200">
                  {'★'.repeat(selectedChar.rank)}
                </span>
                {selectedChar.release > 0 && (
                  <span className="rounded-full border border-white/15 bg-black/25 px-2.5 py-1 text-[11px] text-slate-300">
                    Lançado em{' '}
                    {new Date(selectedChar.release * 1000).toLocaleDateString('pt-BR', {
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>
                )}
                {owned ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    Na sua conta · Nv.{owned.level} C{owned.constellation}
                  </span>
                ) : (
                  <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-slate-300">
                    Ainda não obtido
                  </span>
                )}
              </div>

              <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {selectedChar.name}
              </h1>
              {(lore?.title || lore?.weaponType) && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200">
                  {lore.title && <span className="font-semibold">{lore.title}</span>}
                  {lore.title && lore.weaponType && <span className="opacity-50">·</span>}
                  {lore.weaponType && (
                    <span className="rounded-full border border-white/15 bg-black/25 px-2.5 py-0.5 text-[11px] text-slate-200">
                      {lore.weaponType}
                    </span>
                  )}
                </div>
              )}
              {lore?.description && (
                <p className="text-xs leading-relaxed text-slate-300">{lore.description}</p>
              )}

              <div className="flex flex-wrap gap-2.5 pt-2">
                {owned && (
                  <button
                    type="button"
                    onClick={() => onOpenOwnedCharDetail(owned.id)}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Abrir Build na Minha Conta
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onPlanGoal({
                      charId: selectedChar.id,
                      charName: selectedChar.name,
                      element: selectedChar.element,
                      isOwned: Boolean(owned)
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-400/10 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/20"
                >
                  <Target className="h-3.5 w-3.5" />
                  Planejar Meta / Pré-Farm
                </button>
              </div>
            </div>

            <div className="relative flex h-72 items-center justify-center sm:h-96 lg:col-span-6">
              <img
                src={fullSplash}
                alt={selectedChar.name}
                className="h-full w-full object-contain drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)]"
                onError={(e) => {
                  if (e.currentTarget.src !== selectedChar.avatarUrl) {
                    e.currentTarget.src = selectedChar.avatarUrl;
                  }
                }}
              />
            </div>
          </div>
        </section>

        {/* Guia de Build Recomendada (Estilo Seelie/Shiori: Sets, Atributos Principais & Dica) */}
        {(() => {
          const ideal = getCharacterIdealBuild({
            name: selectedChar.name,
            element: selectedChar.element
          });
          return (
            <section className="nexus-celestial-card rounded-2xl p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-amber-200">
                  <Sparkles className="h-4 w-4" />
                  Guia de Build Recomendada
                </h2>
                <span className="rounded-full border border-amber-300/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                  {ideal.roleLabel}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Conjuntos de Artefatos
                  </div>
                  <ul className="space-y-1 text-xs font-semibold text-white">
                    {ideal.recommendedSets.map((s) => (
                      <li key={s}>• {s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Atributos Principais
                  </div>
                  <div className="space-y-1 text-xs text-slate-200">
                    <div><strong className="text-amber-200">Areia:</strong> {ideal.recommendedMainStats.sands}</div>
                    <div><strong className="text-amber-200">Cálice:</strong> {ideal.recommendedMainStats.goblet}</div>
                    <div><strong className="text-amber-200">Tiara:</strong> {ideal.recommendedMainStats.circlet}</div>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Dica de Build
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{ideal.tip}</p>
                </div>
              </div>
            </section>
          );
        })()}

        {/* Talentos & Constelações */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="nexus-celestial-card rounded-2xl p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-amber-200">
              <Sparkles className="h-4 w-4" />
              Talentos de Combate
            </h2>
            {loadingLore && talents.length === 0 ? (
              <p className="text-xs text-slate-400">Carregando talentos oficiais...</p>
            ) : talents.length > 0 ? (
              <div className="space-y-2.5">
                {talents.map((t, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-white/10 bg-black/30 p-3.5"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{t.name}</span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                        {i === 0 ? 'Ataque Normal' : i === 1 ? 'Habilidade' : 'Supremo'}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">{t.desc}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Os detalhes completos de talentos estão sendo atualizados pela enciclopédia oficial.
              </p>
            )}

            {passives.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Talentos Passivos
                </h3>
                {passives.map((p, idx) => (
                  <div key={idx} className="rounded-xl border border-white/10 bg-black/25 p-3">
                    <div className="mb-1 text-xs font-bold text-white">{p.name}</div>
                    <p className="text-[11px] leading-relaxed text-slate-300">{p.desc}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="nexus-celestial-card rounded-2xl p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-amber-200">
              <Gem className="h-4 w-4" />
              Constelações (C1 – C6)
            </h2>
            {loadingLore && constellations.length === 0 ? (
              <p className="text-xs text-slate-400">Carregando constelações...</p>
            ) : constellations.length > 0 ? (
              <div className="space-y-2">
                {constellations.map((c, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-white/10 bg-black/30 p-3"
                  >
                    <div className="mb-1 flex items-center gap-2">
                      <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-amber-200">
                        C{i + 1}
                      </span>
                      <span className="text-xs font-bold text-white">{c.name}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-300">{c.desc}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                As constelações deste personagem recém-lançado aparecerão automaticamente assim que publicadas pela enciclopédia.
              </p>
            )}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Cabeçalho da Biblioteca */}
      <section className="nexus-celestial-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-display text-lg font-extrabold text-white sm:text-xl">
              <BookOpen className="h-5 w-5 text-amber-300" />
              Biblioteca de Teyvat
            </h1>
            <p className="text-xs text-slate-400">
              Enciclopédia completa com todos os personagens, armas e conjuntos de artefatos do jogo.
            </p>
          </div>

          <div className="grid w-full grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-black/30 p-1 sm:flex sm:w-auto sm:flex-wrap sm:gap-1.5 sm:rounded-full">
            <button
              type="button"
              onClick={() => setSubTab('characters')}
              className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition sm:gap-1.5 sm:rounded-full sm:px-3.5 sm:text-xs ${
                subTab === 'characters'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Personagens ({avatars.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('weapons')}
              className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition sm:gap-1.5 sm:rounded-full sm:px-3.5 sm:text-xs ${
                subTab === 'weapons'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Swords className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Armas ({weapons.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('artifacts')}
              className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition sm:gap-1.5 sm:rounded-full sm:px-3.5 sm:text-xs ${
                subTab === 'artifacts'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Gem className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Artefatos ({relics.length})</span>
            </button>
          </div>
        </div>

        {/* Barra de Busca e Filtros */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                subTab === 'characters'
                  ? 'Buscar personagem...'
                  : subTab === 'weapons'
                    ? 'Buscar arma...'
                    : 'Buscar artefato ou efeito...'
              }
              className="w-full rounded-xl border border-white/15 bg-black/35 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-amber-300/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
            {([0, 5, 4] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRarityFilter(r)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  rarityFilter === r
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {r === 0 ? 'Todos' : `${r}★`}
              </button>
            ))}
          </div>

          {subTab !== 'artifacts' && (
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
              {(
                [
                  ['all', 'Todos'],
                  ['owned', 'Na Conta'],
                  ['missing', 'Faltam']
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setOwnedFilter(k)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    ownedFilter === k
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          {subTab !== 'artifacts' && (
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'release' | 'rarity' | 'name' | 'owned')
              }
              aria-label="Organizar por"
              className="rounded-xl border border-white/15 bg-black/35 px-3 py-1.5 text-xs font-semibold text-white focus:border-amber-300/60 focus:outline-none"
            >
              <option value="release">Organizar: Lançamento</option>
              <option value="rarity">Organizar: Raridade</option>
              <option value="owned">Organizar: Na Conta primeiro</option>
              <option value="name">Organizar: Nome (A–Z)</option>
            </select>
          )}
        </div>

        {subTab === 'characters' && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setElFilter('all')}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                elFilter === 'all'
                  ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                  : 'border-white/10 bg-black/25 text-slate-300 hover:text-white'
              }`}
            >
              Todos Elementos
            </button>
            {ALL_ELEMENTS.map((el) => {
              const active = elFilter === el;
              return (
                <button
                  key={el}
                  type="button"
                  onClick={() => setElFilter(active ? 'all' : el)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'border-amber-300 bg-white/15 text-white'
                      : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <ElementIcon element={el} className="h-3.5 w-3.5" color={ELEMENT_THEME[el].color} />
                  {el}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ABA 1: TODOS OS PERSONAGENS */}
      {subTab === 'characters' && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {filteredAvatars.map((a) => {
            const el = ELEMENT_THEME[a.element];
            const owned = findOwned(a);
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setSelectedChar(a)}
                className={`group relative overflow-hidden rounded-2xl border text-left transition duration-200 hover:-translate-y-1 ${
                  a.rank === 5 ? 'nx-lib-card-5' : 'nx-lib-card-4'
                }`}
              >
                <div className="relative aspect-square w-full overflow-hidden">
                  <img
                    src={a.avatarUrl}
                    alt={a.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <span className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 backdrop-blur-sm">
                    <ElementIcon element={a.element} className="h-3.5 w-3.5" color={el.color} />
                  </span>
                  {a.isNew && (
                    <span className="nx-keep-dark-text absolute bottom-2 left-2 rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow">
                      NOVO
                    </span>
                  )}
                  {owned && (
                    <span className="nx-keep-dark-text absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-full bg-emerald-500/90 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
                      <Check className="h-2.5 w-2.5" />
                      C{owned.constellation}
                    </span>
                  )}
                </div>
                <div className="p-2.5">
                  <div className="truncate text-xs font-bold text-white">{a.name}</div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px]">
                    <span className={a.rank === 5 ? 'text-amber-300' : 'text-purple-300'}>
                      {'★'.repeat(a.rank)}
                    </span>
                    <span className="text-slate-400">{a.element}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* ABA 2: TODAS AS ARMAS (Clicáveis para ver Passiva R1/R5 e Atributos!) */}
      {subTab === 'weapons' && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {filteredWeapons.map((w) => {
            const owned = isWeaponOwned(w);
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWeapon(w)}
                className={`group relative overflow-hidden rounded-2xl border p-3 text-left transition hover:-translate-y-1 ${
                  w.rank === 5 ? 'nx-lib-card-5' : 'nx-lib-card-4'
                }`}
              >
                {w.isNew && (
                  <span className="nx-keep-dark-text absolute left-2 top-2 rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow">
                    NOVO
                  </span>
                )}
                {owned && (
                  <span className="nx-keep-dark-text absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-full bg-emerald-500/90 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
                    <Check className="h-2.5 w-2.5" />
                    Na Conta
                  </span>
                )}
                <div className="mx-auto mb-2 flex h-20 w-20 items-center justify-center">
                  <img
                    src={w.iconUrl}
                    alt={w.name}
                    loading="lazy"
                    className="h-full w-full object-contain transition duration-300 group-hover:scale-110"
                  />
                </div>
                <div className="line-clamp-2 text-center text-xs font-bold text-white">{w.name}</div>
                <div
                  className={`mt-1 text-center text-[10px] ${
                    w.rank === 5 ? 'text-amber-300' : 'text-purple-300'
                  }`}
                >
                  {'★'.repeat(w.rank)}
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* ABA 3: TODOS OS ARTEFATOS */}
      {subTab === 'artifacts' && (
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredRelics.map((r) => (
            <div
              key={r.id}
              className="nexus-celestial-card flex items-start gap-3.5 rounded-2xl p-4"
            >
              <div
                className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border p-1.5 ${
                  r.maxRarity === 5
                    ? 'border-amber-300/40 bg-amber-400/10'
                    : 'border-purple-300/30 bg-purple-500/10'
                }`}
              >
                <img src={r.iconUrl} alt={r.name} loading="lazy" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <h3 className="truncate font-display text-sm font-bold text-white">{r.name}</h3>
                    {r.isNew && (
                      <span className="nx-keep-dark-text shrink-0 rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow">
                        NOVO
                      </span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 text-[10px] ${
                      r.maxRarity === 5 ? 'text-amber-300' : 'text-purple-300'
                    }`}
                  >
                    {'★'.repeat(r.maxRarity)}
                  </span>
                </div>
                {r.twoPc && (
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    <strong className="text-amber-200">2 peças:</strong> {r.twoPc}
                  </p>
                )}
                {r.fourPc && (
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    <strong className="text-sky-300">4 peças:</strong> {r.fourPc}
                  </p>
                )}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
