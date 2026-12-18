'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Flame, Plus, Search, Sparkles, Target, Trash2, Zap } from 'lucide-react';
import { AscensionCalculator } from '@/components/AscensionCalculator';
import { ElementIcon } from '@/components/ElementIcon';
import { ELEMENT_THEME, enkaAsset } from '@/lib/assets';
import { evaluateBuild } from '@/lib/cv';
import { getCharacterIdealBuild } from '@/lib/ideal-builds';
import { resolveWikiWeaponsForChar } from '@/lib/wiki-signatures';
import yattaAvatars from '@/lib/enka-store/yatta-avatar-pt.json';
import yattaWeapons from '@/lib/enka-store/yatta-weapon-pt.json';
import type { CharacterBuild, CharacterGoal, ElementType } from '@/types/nexus';

interface CatalogAvatarItem {
  id: number;
  name: string;
  rank?: number;
  element?: string;
  weaponType?: string;
  icon: string;
}

interface CatalogWeaponItem {
  id: number;
  name: string;
  route?: string;
  rank?: number;
  type?: string;
  icon: string;
}

const ALL_CATALOG_AVATARS: CatalogAvatarItem[] = Object.values(
  (yattaAvatars as unknown as { data: { items: Record<string, CatalogAvatarItem> } }).data.items
)
  .filter((a) => a.name && a.icon)
  .sort((a, b) => (b.rank || 4) - (a.rank || 4) || a.name.localeCompare(b.name, 'pt-BR'));

const ALL_CATALOG_WEAPONS: CatalogWeaponItem[] = Object.values(
  (yattaWeapons as unknown as { data: { items: Record<string, CatalogWeaponItem> } }).data.items
)
  .filter((w) => w.name && w.icon && (w.rank || 3) >= 4)
  .sort((a, b) => (b.rank || 4) - (a.rank || 4) || a.name.localeCompare(b.name, 'pt-BR'));

const RECOMMENDED_WEAPONS_BY_CHAR: Array<{ match: RegExp; signature?: string; weapons: string[] }> = [
  { match: /anastasya|tsaritsa/i, signature: 'Silverdawn', weapons: ['Silverdawn', 'Aqua Simulacra', 'Estrela Invernal', 'Arco de Favonius'] },
  { match: /danica/i, signature: 'Torrents of Spring', weapons: ['Torrents of Spring', 'Túmulo do Lobo', 'Espinha Dorsal da Serpente', 'Espadão de Favonius'] },
  { match: /mavuika/i, signature: 'Mil Sóis Ardentes', weapons: ['Mil Sóis Ardentes', 'Sinal dos Mares', 'Túmulo do Lobo', 'Espinha Dorsal da Serpente'] },
  { match: /furina/i, signature: 'Esplendor das Águas Silenciosas', weapons: ['Esplendor das Águas Silenciosas', 'Espada Pútrida', 'Lâmina do Rio Cendré', 'Espada de Favonius'] },
  { match: /neuvillette/i, signature: 'Rito do Fluxo Eterno', weapons: ['Rito do Fluxo Eterno', 'Jade Sacrificial', 'Protótipo Âmbar', 'Sinfonia dos Indolentes'] },
  { match: /arlecchino/i, signature: 'Semblante da Lua Carmesim', weapons: ['Semblante da Lua Carmesim', 'Lança de Jade Primitiva', 'Báculo de Homa', 'Borla Branca'] },
  { match: /skirk/i, weapons: ['Cortadora da Neblina Reforjada', 'Cortador de Jade Primordial', 'Lâmina Amenoma Kageuchi', 'Espada de Favonius'] },
  { match: /columbina/i, weapons: ['Rito do Fluxo Eterno', 'Protótipo Âmbar', 'Histórias Extraordinárias de Caçadores de Dragões', 'Códex de Favonius'] },
  { match: /varesa/i, weapons: ['Sinfonia dos Indolentes', 'Oração Perdida aos Ventos Sagrados', 'Pérola Solar', 'Atlas Celestial'] },
  { match: /zibai/i, weapons: ['Uraku Misugiri', 'Cortador de Jade Primordial', 'Haste de Cinábrio', 'Espada de Favonius'] },
  { match: /citlali/i, weapons: ['Sonhos Flutuantes das Mil Noites', 'Memórias de Sacrifício', 'Histórias Extraordinárias de Caçadores de Dragões', 'Códex de Favonius'] },
  { match: /xilonen/i, signature: 'Canção da Patrulha do Pico', weapons: ['Canção da Patrulha do Pico', 'Espada de Favonius', 'Flauta de Ezpitzal', 'Espada do Sacrifício'] },
  { match: /kazuha/i, signature: 'Juramento pela Liberdade', weapons: ['Juramento pela Liberdade', 'Espinho de Ferro', 'Luz Lunar de Xiphos', 'Espada de Favonius'] },
  { match: /raiden|shogun/i, signature: 'Luz do Cortador de Grama', weapons: ['Luz do Cortador de Grama', 'A Fisgada', 'Espinha Celestial', 'Lança de Favonius'] },
  { match: /nahida/i, signature: 'Sonhos Flutuantes das Mil Noites', weapons: ['Sonhos Flutuantes das Mil Noites', 'Memórias de Sacrifício', 'Sinfonia dos Indolentes', 'Códex de Favonius'] },
  { match: /yelan/i, signature: 'Aqua Simulacra', weapons: ['Aqua Simulacra', 'Arco de Favonius', 'Elegia do Suspiro Final', 'Arco do Sacrifício'] },
  { match: /zhongli/i, signature: 'Perfuradora Prismática', weapons: ['Báculo de Homa', 'Lança de Favonius', 'Perfuradora Prismática', 'Borla Preta'] },
  { match: /hu tao/i, signature: 'Báculo de Homa', weapons: ['Báculo de Homa', 'Perdição do Dragão', 'Lança do Duelo', 'Balada dos Fiordes'] },
  { match: /bennett/i, weapons: ['Falcão', 'Cortadora da Neblina Reforjada', 'Espada de Madeira', 'Espada de Favonius'] },
  { match: /xiangling/i, weapons: ['A Fisgada', 'Luz do Cortador de Grama', 'Perdição do Dragão', 'Lança de Favonius'] },
  { match: /xingqiu/i, weapons: ['Espada do Sacrifício', 'Espada de Favonius', 'Cortador de Jade Primordial', 'Espada Celestial'] }
];

const FALLBACK_BY_WEAPON_TYPE: Record<string, string[]> = {
  WEAPON_SWORD_ONE_HAND: ['Cortadora da Neblina Reforjada', 'Cortador de Jade Primordial', 'Espada de Favonius', 'Espada do Sacrifício'],
  WEAPON_CLAYMORE: ['Túmulo do Lobo', 'Espinha Dorsal da Serpente', 'Espadão de Favonius', 'Espadão do Sacrifício'],
  WEAPON_POLE: ['Báculo de Homa', 'Lança de Jade Primitiva', 'A Fisgada', 'Lança de Favonius'],
  WEAPON_CATALYST: ['Sinfonia dos Indolentes', 'Oração Perdida aos Ventos Sagrados', 'Códex de Favonius', 'Protótipo Âmbar'],
  WEAPON_BOW: ['Aqua Simulacra', 'Estrela Invernal', 'Arco de Favonius', 'Último Acorde']
};

function getRecommendedWeaponsForChar(
  name: string,
  _el: ElementType,
  weaponType?: string
): { weapons: string[]; hasVerifiedSignature: boolean } {
  const clean = name.trim();
  if (!clean) return { weapons: [], hasVerifiedSignature: false };
  const exact = RECOMMENDED_WEAPONS_BY_CHAR.find((r) => r.match.test(clean));
  if (exact) {
    return { weapons: exact.weapons, hasVerifiedSignature: Boolean(exact.signature) };
  }
  if (weaponType && FALLBACK_BY_WEAPON_TYPE[weaponType]) {
    return { weapons: FALLBACK_BY_WEAPON_TYPE[weaponType], hasVerifiedSignature: false };
  }
  return { weapons: [], hasVerifiedSignature: false };
}

function mapCatalogElement(raw?: string): ElementType {
  if (!raw) return 'Hydro';
  const k = raw.toLowerCase();
  if (k.includes('fire') || k.includes('pyro')) return 'Pyro';
  if (k.includes('water') || k.includes('hydro')) return 'Hydro';
  if (k.includes('ice') || k.includes('cryo') || k.includes('frost')) return 'Cryo';
  if (k.includes('elec')) return 'Electro';
  if (k.includes('wind') || k.includes('anemo')) return 'Anemo';
  if (k.includes('rock') || k.includes('geo')) return 'Geo';
  if (k.includes('grass') || k.includes('dendro')) return 'Dendro';
  return 'Hydro';
}

export interface GoalPresetPayload {
  charId?: string;
  charName?: string;
  element?: ElementType;
  weaponName?: string;
  isOwned?: boolean;
}

interface GoalsViewProps {
  goals: CharacterGoal[];
  characters: CharacterBuild[];
  initialGoalPreset?: GoalPresetPayload | null;
  onClearGoalPreset?: () => void;
  onAddGoal: (goal: CharacterGoal) => void;
  onDeleteGoal: (id: string) => void;
  onUpdateMaterial: (goalId: string, matId: string, delta: number) => void;
}

export function GoalsView({
  goals,
  characters,
  initialGoalPreset,
  onClearGoalPreset,
  onAddGoal,
  onDeleteGoal,
  onUpdateMaterial
}: GoalsViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [subTab, setSubTab] = useState<'goals' | 'calc'>('goals');
  const [liveAvatars, setLiveAvatars] = useState<
    Array<{
      id: string;
      name: string;
      rank: number;
      element?: string;
      weaponType?: string;
      avatarUrl: string;
      release?: number;
    }>
  >([]);
  const [liveWeapons, setLiveWeapons] = useState<
    Array<{ id: string; name: string; route?: string; rank: number; weaponType?: string; iconUrl: string }>
  >([]);

  // Busca automaticamente o catálogo AO VIVO de personagens e armas mais recentes do Genshin Impact!
  useEffect(() => {
    let active = true;
    fetch('/api/catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.avatars) && data.avatars.length > 0) setLiveAvatars(data.avatars);
        if (Array.isArray(data.weapons) && data.weapons.length > 0) setLiveWeapons(data.weapons);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [selectedOwnedId, setSelectedOwnedId] = useState<string>('');
  const [showAllWeapons, setShowAllWeapons] = useState(false);
  const [realCharMaterials, setRealCharMaterials] = useState<
    Array<{
      id: string;
      name: string;
      iconUrl: string;
      category: 'chefe' | 'livro' | 'semanal' | 'gema' | 'local';
      need: number;
      domainDays?: string;
    }>
  >([]);
  const [charDomainDays, setCharDomainDays] = useState<string | undefined>(undefined);
  const [charSearch, setCharSearch] = useState('');
  const [weaponSearch, setWeaponSearch] = useState('');
  const [charName, setCharName] = useState('');
  const [element, setElement] = useState<ElementType>('Hydro');
  const [isUpcoming, setIsUpcoming] = useState(false);
  const [targetConst, setTargetConst] = useState(2);
  const [targetTalents, setTargetTalents] = useState<[number, number, number]>([9, 9, 9]);
  const [targetWeapon, setTargetWeapon] = useState('');
  const [wantSig, setWantSig] = useState(true);
  const [targetCr, setTargetCr] = useState(75);
  const [targetCd, setTargetCd] = useState(220);
  const [targetEr, setTargetEr] = useState(160);
  const [notes, setNotes] = useState('');

  // Quando o usuário clica em "Planejar Meta / Pré-Farm" na Biblioteca (ex.: Anastasya), abre o formulário já preenchido com ela!
  useEffect(() => {
    if (!initialGoalPreset) return;
    setSubTab('goals');
    setShowForm(true);
    if (initialGoalPreset.charId) setSelectedOwnedId(initialGoalPreset.charId);
    if (initialGoalPreset.charName) {
      setCharName(initialGoalPreset.charName);
      setCharSearch(initialGoalPreset.charName);
    }
    if (initialGoalPreset.element) setElement(initialGoalPreset.element);
    if (typeof initialGoalPreset.isOwned === 'boolean') {
      setIsUpcoming(!initialGoalPreset.isOwned);
      setTargetConst(initialGoalPreset.isOwned ? 2 : 0);
    }
    if (initialGoalPreset.weaponName) {
      setTargetWeapon(initialGoalPreset.weaponName);
      setWeaponSearch(initialGoalPreset.weaponName);
    }
    onClearGoalPreset?.();
  }, [initialGoalPreset, onClearGoalPreset]);

  const ownedById = useMemo(
    () => new Map(characters.map((c) => [c.id, c])),
    [characters]
  );

  // Mescla catálogo AO VIVO + local + personagens da conta (inclui weaponType oficial de TODOS os 141 personagens!)
  const allCharactersList = useMemo(() => {
    const byId = new Map<
      string,
      {
        id: string;
        name: string;
        rank: number;
        element?: string;
        weaponType?: string;
        avatarUrl: string;
        release?: number;
      }
    >();
    for (const item of ALL_CATALOG_AVATARS) {
      const idStr = String(item.id);
      byId.set(idStr, {
        id: idStr,
        name: item.name,
        rank: item.rank || 4,
        element: item.element,
        weaponType: item.weaponType,
        avatarUrl: enkaAsset(item.icon)
      });
    }
    for (const live of liveAvatars) {
      const prev = byId.get(live.id);
      byId.set(live.id, {
        ...live,
        weaponType: live.weaponType || prev?.weaponType
      });
    }
    for (const owned of characters) {
      if (!byId.has(owned.id)) {
        byId.set(owned.id, {
          id: owned.id,
          name: owned.name,
          rank: owned.rarity,
          element: owned.element,
          avatarUrl: owned.avatarUrl
        });
      }
    }
    // Ordena os lançamentos mais recentes primeiro (maior release/id), depois 5★ → 4★
    return Array.from(byId.values()).sort(
      (a, b) =>
        (b.release || 0) - (a.release || 0) ||
        b.rank - a.rank ||
        a.name.localeCompare(b.name, 'pt-BR')
    );
  }, [characters, liveAvatars]);

  const allWeaponsList = useMemo(() => {
    const inferType = (id: string) => {
      if (id.startsWith('11')) return 'WEAPON_SWORD_ONE_HAND';
      if (id.startsWith('12')) return 'WEAPON_CLAYMORE';
      if (id.startsWith('13')) return 'WEAPON_POLE';
      if (id.startsWith('14')) return 'WEAPON_CATALYST';
      if (id.startsWith('15')) return 'WEAPON_BOW';
      return undefined;
    };
    const byId = new Map<
      string,
      { id: string; name: string; route?: string; rank: number; weaponType?: string; iconUrl: string }
    >();
    for (const w of ALL_CATALOG_WEAPONS) {
      const idStr = String(w.id);
      byId.set(idStr, {
        id: idStr,
        name: w.name,
        route: w.route,
        rank: w.rank || 4,
        weaponType: w.type || inferType(idStr),
        iconUrl: enkaAsset(w.icon)
      });
    }
    for (const live of liveWeapons) {
      const prev = byId.get(live.id);
      byId.set(live.id, {
        ...live,
        route: live.route || prev?.route,
        weaponType: live.weaponType || prev?.weaponType || inferType(live.id)
      });
    }
    return Array.from(byId.values()).sort(
      (a, b) => b.rank - a.rank || a.name.localeCompare(b.name, 'pt-BR')
    );
  }, [liveWeapons]);

  const selectedCharCatalog = useMemo(
    () =>
      allCharactersList.find(
        (c) =>
          (selectedOwnedId && c.id === selectedOwnedId) ||
          (charName.trim() && c.name.toLowerCase() === charName.trim().toLowerCase())
      ) || null,
    [allCharactersList, selectedOwnedId, charName]
  );

  const selectedCharWeaponType = selectedCharCatalog?.weaponType;

  // Busca materiais REAIS de ascensão e talentos do personagem selecionado (estilo Seelie.me via Yatta.moe PT!)
  useEffect(() => {
    const cid = selectedCharCatalog?.id;
    if (!cid || !/^\d+$/.test(cid)) {
      setRealCharMaterials([]);
      setCharDomainDays(undefined);
      return;
    }
    let active = true;
    fetch(`/api/char-materials?id=${encodeURIComponent(cid)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setRealCharMaterials(Array.isArray(data.materials) ? data.materials : []);
        setCharDomainDays(data.domainDays || undefined);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedCharCatalog?.id]);

  const filteredCatalogChars = useMemo(() => {
    const q = charSearch.trim().toLowerCase();
    return q
      ? allCharactersList.filter((c) => c.name.toLowerCase().includes(q))
      : allCharactersList;
  }, [allCharactersList, charSearch]);

  // Filtra ESTRITAMENTE pelo tipo de arma do personagem escolhido (nunca mostra espada para catalisador ou arco para espadão!)
  const filteredCatalogWeapons = useMemo(() => {
    const q = weaponSearch.trim().toLowerCase();
    return allWeaponsList.filter((w) => {
      if (selectedCharWeaponType && w.weaponType && w.weaponType !== selectedCharWeaponType) {
        return false;
      }
      if (q && !w.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allWeaponsList, weaponSearch, selectedCharWeaponType]);

  // Sugestões inteligentes 2.0 baseadas nas builds reais da conta
  const smartSuggestions = useMemo(() => {
    const existingIds = new Set(goals.map((g) => g.characterId.toLowerCase()));
    const existingNames = new Set(goals.map((g) => g.characterName.toLowerCase()));

    return characters
      .filter(
        (c) =>
          !existingIds.has(c.id.toLowerCase()) &&
          !existingNames.has(c.name.toLowerCase())
      )
      .map((c) => {
        const ev = evaluateBuild(c);
        const lowTalents = c.talents ? Math.min(...c.talents) < 8 : false;
        const priority =
          (c.rarity === 5 ? 25 : 10) +
          (ev.idealScore > 0 ? 100 - ev.idealScore : 45) +
          (lowTalents ? 15 : 0);
        return { ch: c, ev, priority, lowTalents };
      })
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 4);
  }, [characters, goals]);

  const handleQuickCreateFromSuggestion = (ch: CharacterBuild) => {
    const ev = evaluateBuild(ch);
    const targets = ev.idealBuild.targets;
    const now = Date.now();
    onAddGoal({
      id: `goal_${now}`,
      characterId: ch.id,
      characterName: ch.name,
      element: ch.element,
      isUpcoming: false,
      targetConstellation: Math.min(6, ch.constellation + 1),
      targetWeapon: ch.weapon.name || 'Arma Assinatura',
      wantSignatureWeapon: false,
      targetTalents: [8, 9, 10],
      targetCritRate: Math.round(targets.critRate ?? 70),
      targetCritDmg: Math.round(targets.critDmg ?? 180),
      targetEr: Math.round(targets.er ?? 140),
      notes: `Meta sugerida (${ev.idealBuild.roleLabel} · atual ${ev.idealScore}% Ideal).`,
      materials: [
        { id: `m1_${now}`, name: 'Material de Chefe', have: ch.level >= 80 ? 46 : 0, need: 46, category: 'chefe' },
        { id: `m2_${now}`, name: 'Livros de Talento', have: 0, need: 114, category: 'livro' },
        { id: `m3_${now}`, name: 'Chefe Semanal', have: 0, need: 18, category: 'semanal' },
        { id: `m4_${now}`, name: 'Especialidade Local', have: ch.level >= 80 ? 168 : 0, need: 168, category: 'local' }
      ]
    });
  };

  const handleSelectOwnedChar = (id: string) => {
    setSelectedOwnedId(id);
    if (id === '__future__') {
      setIsUpcoming(true);
      setCharName('');
      return;
    }
    const found = characters.find((c) => c.id === id);
    if (found) {
      setIsUpcoming(false);
      setCharName(found.name);
      setElement(found.element);
      setTargetConst(Math.min(6, found.constellation + 1));
      setTargetWeapon(found.weapon.name || 'Arma Assinatura');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const chosenOwned =
      selectedOwnedId && selectedOwnedId !== '__future__'
        ? characters.find((c) => c.id === selectedOwnedId)
        : undefined;
    const cleanName = (chosenOwned?.name || charName).trim();
    if (!cleanName) return;
    const newGoal: CharacterGoal = {
      id: `goal_${Date.now()}`,
      characterId: chosenOwned?.id || cleanName.toLowerCase().replace(/\s+/g, '-'),
      characterName: cleanName,
      element: chosenOwned?.element || element,
      isUpcoming,
      bannerEta: isUpcoming ? 'Banner Futuro' : undefined,
      targetConstellation: targetConst,
      targetWeapon: targetWeapon.trim() || 'Arma Assinatura',
      wantSignatureWeapon: wantSig,
      targetTalents,
      targetCritRate: isUpcoming ? 0 : targetCr,
      targetCritDmg: isUpcoming ? 0 : targetCd,
      targetEr: isUpcoming ? 0 : targetEr,
      notes:
        notes.trim() ||
        (charDomainDays
          ? `Domínio de livros: ${charDomainDays}`
          : 'Meta personalizada de build e banner.'),
      materials:
        realCharMaterials.length > 0
          ? realCharMaterials.map((m, idx) => ({
              id: `m${idx}_${Date.now()}`,
              name: m.domainDays ? `${m.name} (${m.domainDays})` : m.name,
              have: 0,
              need: m.need,
              category: m.category
            }))
          : [
              { id: `m1_${Date.now()}`, name: 'Material de Chefe', have: 0, need: 46, category: 'chefe' },
              { id: `m2_${Date.now()}`, name: 'Livros de Talento', have: 0, need: 114, category: 'livro' },
              { id: `m3_${Date.now()}`, name: 'Chefe Semanal', have: 0, need: 18, category: 'semanal' },
              { id: `m4_${Date.now()}`, name: 'Especialidade Local', have: 0, need: 168, category: 'local' }
            ]
    };
    onAddGoal(newGoal);
    setSelectedOwnedId('');
    setCharName('');
    setNotes('');
    setShowForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">
            Metas de Personagens &amp; Pré-Farm
          </h2>
          <p className="text-xs text-slate-400">
            Defina constelação, arma assinatura, atributos-alvo e acompanhe materiais para personagens atuais ou futuros.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-white/10 bg-black/35 p-1">
            <button
              type="button"
              onClick={() => setSubTab('goals')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                subTab === 'goals'
                  ? 'bg-[#F3EFE7] text-[#050811]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Minhas Metas
            </button>
            <button
              type="button"
              onClick={() => setSubTab('calc')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                subTab === 'calc'
                  ? 'bg-[#F3EFE7] text-[#050811]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Calculadora
            </button>
          </div>
          {subTab === 'goals' && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-amber-300 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              Nova Meta
            </button>
          )}
        </div>
      </div>

      {subTab === 'calc' && <AscensionCalculator characters={characters} />}

      {subTab === 'goals' && showForm && (
        <form
          onSubmit={handleSubmit}
          className="nexus-glass space-y-4 rounded-2xl p-4 sm:p-5"
        >
          {/* 1. Seletor Visual de Personagens (isola o escolhido com botão "Trocar / Desselecionar"!) */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-white">
                1. Personagem da Meta
              </label>
              {!charName.trim() ? (
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={charSearch}
                    onChange={(e) => setCharSearch(e.target.value)}
                    placeholder="Buscar personagem..."
                    className="w-full rounded-full border border-white/15 bg-black/40 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCharName('');
                    setSelectedOwnedId('');
                    setCharSearch('');
                    setTargetWeapon('');
                    setShowAllWeapons(false);
                  }}
                  className="rounded-full border border-amber-300/40 bg-amber-400/10 px-3 py-1 text-[11px] font-bold text-amber-200 transition hover:bg-amber-400/20"
                >
                  Trocar / Desselecionar
                </button>
              )}
            </div>

            {charName.trim() ? (() => {
              const matchedCat = allCharactersList.find(
                (c) => c.id === selectedOwnedId || c.name.toLowerCase() === charName.toLowerCase()
              );
              const matchedOwned = ownedById.get(selectedOwnedId);
              const el = ELEMENT_THEME[element];
              const is5 = (matchedCat?.rank || matchedOwned?.rarity || 5) === 5;
              return (
                <div
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                    is5 ? 'nx-lib-card-5' : 'nx-lib-card-4'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={matchedOwned?.avatarUrl || matchedCat?.avatarUrl || 'https://enka.network/ui/UI_ItemIcon_224.png'}
                      alt={charName}
                      className="h-14 w-14 rounded-full border-2 object-cover"
                      style={{ borderColor: el.color }}
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-base font-extrabold text-white">
                          {charName}
                        </span>
                        <span
                          className={`nx-keep-dark-text rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isUpcoming
                              ? 'bg-slate-700 text-white'
                              : 'bg-emerald-500 text-slate-950'
                          }`}
                        >
                          {isUpcoming ? 'Ainda não obtido' : `Na conta · C${matchedOwned?.constellation ?? 0}`}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-300">
                        <ElementIcon element={element} className="h-3.5 w-3.5" color={el.color} />
                        <span>{element}</span>
                        <span>·</span>
                        <span className="text-amber-300">{'★'.repeat(is5 ? 5 : 4)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })() : (
              <>
                <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-2 sm:grid-cols-6 md:grid-cols-8">
                  {filteredCatalogChars.map((item) => {
                    const idStr = item.id;
                    const owned = ownedById.get(idStr);
                    const active = selectedOwnedId === idStr || charName === item.name;
                    return (
                      <button
                        key={idStr}
                        type="button"
                        onClick={() => {
                          setSelectedOwnedId(idStr);
                          setCharName(item.name);
                          const mappedEl = owned?.element || mapCatalogElement(item.element);
                          setElement(mappedEl);
                          setIsUpcoming(!owned);
                          setTargetConst(owned ? Math.min(6, owned.constellation + 1) : 0);
                          setShowAllWeapons(false);
                          setTargetWeapon(owned?.weapon.name || '');
                        }}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition ${
                          item.rank === 5 ? 'nx-lib-card-5' : 'nx-lib-card-4'
                        } ${active ? 'ring-2 ring-amber-300' : ''}`}
                      >
                        <div className="relative">
                          <img
                            src={owned?.avatarUrl || item.avatarUrl}
                            alt={item.name}
                            loading="lazy"
                            className="h-11 w-11 rounded-full object-cover"
                          />
                          <span
                            className={`nx-keep-dark-text absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full px-1.5 text-[8px] font-bold ${
                              owned
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-slate-700 text-white'
                            }`}
                          >
                            {owned ? `C${owned.constellation}` : 'Falta'}
                          </span>
                        </div>
                        <span className="w-full truncate text-[10px] font-semibold text-white">
                          {item.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-400">
                    {filteredCatalogChars.length} personagens listados · Vai lançar em breve?
                  </span>
                  <input
                    type="text"
                    value={selectedOwnedId === '__future__' ? charName : ''}
                    onChange={(e) => {
                      setSelectedOwnedId('__future__');
                      setCharName(e.target.value);
                      setIsUpcoming(true);
                    }}
                    placeholder="Digite o nome de um personagem futuro..."
                    className="min-w-[200px] flex-1 rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[11px] text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>

          {/* 2. Armas Recomendadas (estritamente do tipo do personagem + isola a arma quando selecionada!) */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-white">
                2. Arma Alvo
              </label>
              <div className="flex items-center gap-2">
                {targetWeapon.trim() ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTargetWeapon('');
                      setWeaponSearch('');
                    }}
                    className="rounded-full border border-amber-300/40 bg-amber-400/10 px-3 py-1 text-[11px] font-bold text-amber-200 transition hover:bg-amber-400/20"
                  >
                    Trocar / Desselecionar Arma
                  </button>
                ) : (
                  <>
                    {charName.trim() && (
                      <button
                        type="button"
                        onClick={() => setShowAllWeapons((v) => !v)}
                        className="rounded-full border border-white/15 bg-black/30 px-3 py-1 text-[11px] font-semibold text-amber-200 transition hover:border-amber-300/50"
                      >
                        {showAllWeapons ? 'Mostrar só recomendadas' : 'Ver todas compatíveis'}
                      </button>
                    )}
                    {(showAllWeapons || !charName.trim()) && (
                      <div className="relative w-44 sm:w-56">
                        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={weaponSearch}
                          onChange={(e) => setWeaponSearch(e.target.value)}
                          placeholder="Buscar arma..."
                          className="w-full rounded-full border border-white/15 bg-black/40 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {targetWeapon.trim() ? (() => {
              const catMatch = allWeaponsList.find(
                (w) => w.name.toLowerCase() === targetWeapon.trim().toLowerCase()
              );
              const rank = catMatch?.rank || (wantSig ? 5 : 4);
              return (
                <div
                  className={`flex items-center gap-3 rounded-2xl border p-3.5 ${
                    rank === 5 ? 'nx-lib-card-5' : 'nx-lib-card-4'
                  }`}
                >
                  {catMatch?.iconUrl ? (
                    <img
                      src={catMatch.iconUrl}
                      alt={targetWeapon}
                      className="h-12 w-12 shrink-0 rounded-xl bg-black/35 p-1 object-contain"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                      <Sparkles className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-display text-sm font-extrabold text-white">
                        {targetWeapon}
                      </span>
                      <span className="nx-keep-dark-text rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-black uppercase text-slate-950">
                        Selecionada
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-amber-300">{'★'.repeat(rank)}</div>
                  </div>
                </div>
              );
            })() : charName.trim() && !showAllWeapons ? (() => {
              const { items: wikiWeapons } = resolveWikiWeaponsForChar(
                charName,
                selectedCharWeaponType,
                allWeaponsList
              );
              const ideal = getCharacterIdealBuild({ name: charName, element });

              return (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {wikiWeapons.map((rw, idx) => (
                      <button
                        key={`${rw.name}-${idx}`}
                        type="button"
                        onClick={() => {
                          setTargetWeapon(rw.name);
                          setWantSig(rw.isSignature || rw.rank === 5);
                        }}
                        className={`relative flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition hover:-translate-y-0.5 ${
                          rw.rank === 5 ? 'nx-lib-card-5' : 'nx-lib-card-4'
                        }`}
                      >
                        {rw.iconUrl ? (
                          <img
                            src={rw.iconUrl}
                            alt={rw.name}
                            className="h-11 w-11 shrink-0 rounded-lg bg-black/35 p-0.5 object-contain"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
                            <Sparkles className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <span
                            className={`nx-keep-dark-text mb-0.5 inline-block rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider ${
                              rw.isSignature
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-emerald-500/85 text-slate-950'
                            }`}
                          >
                            {rw.isSignature ? '★ Assinatura · Wiki' : 'Recomendada'}
                          </span>
                          <div className="truncate text-xs font-bold text-white">{rw.name}</div>
                          <div className="text-[9px] text-amber-300">{'★'.repeat(rw.rank)}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Sets recomendados: <strong className="text-amber-200">{ideal.recommendedSets.slice(0, 2).join(' · ')}</strong>
                  </div>
                </div>
              );
            })() : (
              <>
                <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-2 sm:grid-cols-4 lg:grid-cols-6">
                  {filteredCatalogWeapons.map((w) => {
                    const active = targetWeapon === w.name;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          setTargetWeapon(w.name);
                          setWantSig((w.rank || 4) === 5);
                        }}
                        className={`flex items-center gap-2 rounded-xl border p-1.5 text-left transition ${
                          (w.rank || 4) === 5 ? 'nx-lib-card-5' : 'nx-lib-card-4'
                        } ${active ? 'ring-2 ring-amber-300' : ''}`}
                      >
                        <img
                          src={w.iconUrl}
                          alt={w.name}
                          loading="lazy"
                          className="h-9 w-9 shrink-0 rounded-lg bg-black/50 p-0.5 object-contain"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[10px] font-semibold text-white">
                            {w.name}
                          </div>
                          <div className="text-[9px] text-amber-300">
                            {'★'.repeat(w.rank || 4)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-400">
                    {filteredCatalogWeapons.length} armas listadas · Arma futura?
                  </span>
                  <input
                    type="text"
                    value={
                      ALL_CATALOG_WEAPONS.some((w) => w.name === targetWeapon) ? '' : targetWeapon
                    }
                    onChange={(e) => setTargetWeapon(e.target.value)}
                    placeholder="Digite o nome de uma arma futura..."
                    className="min-w-[200px] flex-1 rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[11px] text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>

          {/* 3. Constelação + Metas de Talentos (para TODOS) + Taxa/Dano/Recarga (APENAS se já está na conta!) */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Constelação Alvo (C0–C6)
                </label>
                <input
                  type="number"
                  min={0}
                  max={6}
                  value={targetConst}
                  onChange={(e) => setTargetConst(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Ataque Normal (1–10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={targetTalents[0]}
                  onChange={(e) =>
                    setTargetTalents([
                      Math.max(1, Math.min(10, Number(e.target.value))),
                      targetTalents[1],
                      targetTalents[2]
                    ])
                  }
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Habilidade E (1–10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={targetTalents[1]}
                  onChange={(e) =>
                    setTargetTalents([
                      targetTalents[0],
                      Math.max(1, Math.min(10, Number(e.target.value))),
                      targetTalents[2]
                    ])
                  }
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Supremo Q (1–10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={targetTalents[2]}
                  onChange={(e) =>
                    setTargetTalents([
                      targetTalents[0],
                      targetTalents[1],
                      Math.max(1, Math.min(10, Number(e.target.value)))
                    ])
                  }
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {!isUpcoming && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Taxa Crít. Alvo (%)</label>
                  <input
                    type="number"
                    value={targetCr}
                    onChange={(e) => setTargetCr(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Dano Crít. Alvo (%)</label>
                  <input
                    type="number"
                    value={targetCd}
                    onChange={(e) => setTargetCd(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Recarga Alvo (%)</label>
                  <input
                    type="number"
                    value={targetEr}
                    onChange={(e) => setTargetEr(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            )}
            {/* Prévia dos Materiais Reais do Personagem (Seelie.me) */}
            {realCharMaterials.length > 0 && (
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/5 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-emerald-300">
                    ✦ Materiais Reais de {charName} (serão adicionados ao checklist)
                  </span>
                  {charDomainDays && (
                    <span className="rounded-full border border-amber-300/35 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                      Domínio: {charDomainDays}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {realCharMaterials.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2"
                    >
                      {m.iconUrl && (
                        <img src={m.iconUrl} alt={m.name} className="h-8 w-8 shrink-0 object-contain" />
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-[10px] font-bold text-white">{m.name}</div>
                        <div className="font-mono text-[10px] text-amber-300">×{m.need}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anotação rápida (opcional)..."
              className="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-white/15 px-3.5 py-2 text-xs text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!charName.trim()}
                className="rounded-xl bg-emerald-400 px-5 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-45"
              >
                Salvar Meta
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Sugestões Inteligentes 2.0 baseadas na sua conta */}
      {smartSuggestions.length > 0 && !showForm && (
        <section className="nexus-glass rounded-2xl p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-300" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Sugestões Inteligentes 2.0
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              Crie uma meta calibrada em 1 clique a partir das suas builds
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {smartSuggestions.map(({ ch, ev, lowTalents }) => {
              const el = ELEMENT_THEME[ch.element];
              return (
                <div
                  key={ch.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/10 bg-black/25 p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <img
                      src={ch.avatarUrl}
                      alt={ch.name}
                      className="h-10 w-10 shrink-0 rounded-full border-2 object-cover"
                      style={{ borderColor: el.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-white">
                          {ch.name}
                        </span>
                        <ElementIcon element={ch.element} className="h-3 w-3 shrink-0" color={el.color} />
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {ev.idealScore > 0 ? `${ev.idealScore}% Ideal` : `Nv.${ch.level}`}
                        {lowTalents ? ' · Subir talentos' : ` · ${ev.idealBuild.roleLabel}`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickCreateFromSuggestion(ch)}
                    className="flex w-full items-center justify-center gap-1 rounded-lg border border-amber-300/40 bg-amber-500/15 py-1.5 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Criar Meta
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Estado vazio elegante alinhado à paleta dourada */}
      {goals.length === 0 && !showForm && (
        <div className="nexus-celestial-card flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-amber-400/10 text-amber-300">
            <Target className="h-7 w-7" />
          </div>
          <h3 className="font-display text-lg font-bold text-white">
            Nenhuma meta definida ainda
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
            Planeje constelações, armas assinatura, taxas críticas alvo e checklist de materiais de pré-farm para seus personagens atuais ou futuros.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="mt-5 flex items-center gap-2 rounded-xl border border-amber-300/50 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-amber-500/25 px-5 py-2.5 text-xs font-bold text-amber-200 transition hover:brightness-115"
          >
            <Plus className="h-4 w-4" />
            Criar Primeira Meta
          </button>
        </div>
      )}

      {/* Lista de Cards de Metas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {goals.map((goal) => {
          const owned = characters.find(
            (c) =>
              c.id.toLowerCase() === goal.characterId.toLowerCase() ||
              c.name.toLowerCase() === goal.characterName.toLowerCase()
          );
          const el = ELEMENT_THEME[goal.element];
          const currentConst = owned ? owned.constellation : -1;
          const missingConsts =
            currentConst >= 0
              ? Math.max(0, goal.targetConstellation - currentConst)
              : goal.targetConstellation + 1;

          const hasWeapon = owned
            ? !goal.wantSignatureWeapon ||
              owned.weapon.name
                .toLowerCase()
                .includes(goal.targetWeapon.toLowerCase().split(' ')[0])
            : !goal.wantSignatureWeapon;

          const estWishes = missingConsts * 90 + (hasWeapon ? 0 : 65);

          // Calculadora de progresso e Resina estimada 2.0
          const totalNeed = goal.materials.reduce((acc, m) => acc + m.need, 0);
          const totalHave = goal.materials.reduce((acc, m) => acc + Math.min(m.have, m.need), 0);
          const progressPct = totalNeed > 0 ? Math.round((totalHave / totalNeed) * 100) : 100;
          const estResin = goal.materials.reduce((acc, m) => {
            const rem = Math.max(0, m.need - m.have);
            if (rem === 0) return acc;
            if (m.category === 'chefe') return acc + Math.ceil(rem / 2.5) * 40;
            if (m.category === 'livro') return acc + Math.ceil(rem / 2.2) * 20;
            if (m.category === 'semanal') return acc + Math.ceil(rem / 2) * 30;
            return acc;
          }, 0);
          const estDays = estResin > 0 ? Math.ceil(estResin / 180) : 0;

          return (
            <article
              key={goal.id}
              className="nexus-glass flex flex-col justify-between rounded-2xl p-4"
            >
              <div>
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {(() => {
                      const catAvatar =
                        owned?.avatarUrl ||
                        allCharactersList.find(
                          (c) =>
                            c.id === goal.characterId ||
                            c.name.toLowerCase() === goal.characterName.toLowerCase()
                        )?.avatarUrl;
                      return catAvatar ? (
                        <img
                          src={catAvatar}
                          alt={goal.characterName}
                          className="h-11 w-11 shrink-0 rounded-xl border-2 object-cover"
                          style={{ borderColor: el.color }}
                        />
                      ) : (
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-sm font-bold"
                          style={{
                            borderColor: el.color,
                            backgroundColor: el.glow,
                            color: '#fff'
                          }}
                        >
                          {goal.characterName.charAt(0)}
                        </div>
                      );
                    })()}
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white">
                          {goal.characterName}
                        </h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${el.badgeClass}`}
                        >
                          {goal.element}
                        </span>
                        {goal.isUpcoming && (
                          <span className="flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                            <Sparkles className="h-3 w-3" />
                            Próximo Banner
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">{goal.notes}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteGoal(goal.id)}
                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                    title="Remover meta"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Comparativo Atual vs Meta */}
                <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                  <div>
                    <span className="text-slate-400">Estado na Conta</span>
                    <div className="mt-0.5 font-semibold text-white">
                      {owned
                        ? `C${owned.constellation} · ${owned.weapon.name}`
                        : 'Ainda não obtido'}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400">Sua Meta Definida</span>
                    <div className="mt-0.5 flex items-center gap-1 font-semibold text-sky-300">
                      <Target className="h-3.5 w-3.5" />
                      C{goal.targetConstellation}
                      {goal.wantSignatureWeapon ? ` + ${goal.targetWeapon}` : ''}
                    </div>
                  </div>
                </div>

                {/* Alvos de Talentos + Build (Taxa/Dano/Recarga apenas se já está na conta!) */}
                <div className="mb-3 flex flex-wrap gap-2 text-[11px]">
                  {goal.targetTalents && (
                    <span className="rounded-lg border border-amber-300/30 bg-amber-400/10 px-2.5 py-1 text-amber-200">
                      Talentos: <strong className="font-mono text-white">{goal.targetTalents.join(' / ')}</strong>
                    </span>
                  )}
                  {!goal.isUpcoming && (
                    <>
                      <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-300">
                        Taxa: <strong className="text-white">{goal.targetCritRate}%</strong>
                        {owned?.stats && (
                          <span className="ml-1 text-slate-400">
                            (atual {owned.stats.critRate}%)
                          </span>
                        )}
                      </span>
                      <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-300">
                        Dano: <strong className="text-white">{goal.targetCritDmg}%</strong>
                        {owned?.stats && (
                          <span className="ml-1 text-slate-400">
                            (atual {owned.stats.critDmg}%)
                          </span>
                        )}
                      </span>
                      <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-300">
                        Recarga: <strong className="text-white">{goal.targetEr}%</strong>
                        {owned?.stats && (
                          <span className="ml-1 text-slate-400">
                            (atual {owned.stats.er}%)
                          </span>
                        )}
                      </span>
                    </>
                  )}
                </div>

                {/* Checklist Interativo de Materiais */}
                <div className="grid grid-cols-2 gap-2">
                  {goal.materials.map((mat) => {
                    const complete = mat.have >= mat.need;
                    return (
                      <div
                        key={mat.id}
                        className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs ${
                          complete
                            ? 'border-emerald-400/40 bg-emerald-500/10'
                            : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-medium text-slate-200">
                            {mat.name}
                          </div>
                          <div
                            className={`font-mono text-[11px] ${
                              complete ? 'text-emerald-300' : 'text-amber-200'
                            }`}
                          >
                            {complete && <CheckCircle2 className="mr-1 inline h-3 w-3" />}
                            {mat.have}/{mat.need}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => onUpdateMaterial(goal.id, mat.id, -5)}
                            className="h-6 w-6 rounded border border-white/15 bg-black/40 text-xs hover:bg-white/10"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateMaterial(goal.id, mat.id, 5)}
                            className="h-6 w-6 rounded border border-white/15 bg-black/40 text-xs hover:bg-white/10"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-white/10 pt-2.5 text-xs">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Flame className="h-3.5 w-3.5 text-amber-300" />
                    Progresso de Pré-Farm:{' '}
                    <strong className="font-mono text-white">{progressPct}%</strong>
                  </span>
                  <span className="font-mono text-amber-200">
                    {estResin > 0
                      ? `~${estResin.toLocaleString('pt-BR')} Resina (${estDays}d)`
                      : 'Materiais completos!'}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${progressPct}%`,
                      background: `linear-gradient(90deg, ${el.color}, #fbbf24)`
                    }}
                  />
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <span className="text-slate-400">
                    {estWishes === 0
                      ? 'Meta de constelação e arma já alcançada!'
                      : `Estimativa de desejos: ~${estWishes} tiros`}
                  </span>
                  <span className="font-mono text-sky-300">
                    Talentos {goal.targetTalents.join('/')}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
