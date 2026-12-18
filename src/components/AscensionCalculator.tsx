'use client';

import { useEffect, useMemo, useState } from 'react';
import { Calculator, Sparkles } from 'lucide-react';
import { enkaAsset } from '@/lib/assets';
import yattaAvatars from '@/lib/enka-store/yatta-avatar-pt.json';
import type { CharacterBuild } from '@/types/nexus';

interface CatalogAvatarItem {
  id: number;
  name: string;
  rank?: number;
  icon: string;
}

const CATALOG_LIST: CatalogAvatarItem[] = Object.values(
  (yattaAvatars as unknown as { data: { items: Record<string, CatalogAvatarItem> } }).data.items
)
  .filter((a) => a.name && a.icon)
  .sort((a, b) => (b.rank || 4) - (a.rank || 4) || a.name.localeCompare(b.name, 'pt-BR'));

// Tabelas reais do Genshin Impact (níveis de ascensão 1 → 90)
const LEVEL_STEPS = [1, 20, 40, 50, 60, 70, 80, 90] as const;
const HERO_WITS_AT = [0, 6, 35, 64, 107, 167, 247, 419];
const MORA_LVL_AT = [0, 24_000, 140_000, 256_000, 428_000, 668_000, 988_000, 1_672_000];
const BOSS_MATS_AT = [0, 0, 2, 6, 14, 26, 46, 46];
const LOCAL_SPEC_AT = [0, 3, 13, 33, 63, 108, 168, 168];

// Custo acumulado de 1 talento (Nv. 1 → 10)
const TALENT_MORA = [0, 0, 12_500, 30_000, 55_000, 85_000, 122_500, 242_500, 502_500, 952_500, 1_652_500];
const TALENT_BOOKS_GOLD = [0, 0, 0, 0, 0, 0, 0, 4, 10, 22, 38];
const TALENT_WEEKLY = [0, 0, 0, 0, 0, 0, 0, 1, 2, 4, 6];
const TALENT_CROWNS = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];

interface AscensionCalculatorProps {
  characters: CharacterBuild[];
}

export function AscensionCalculator({ characters }: AscensionCalculatorProps) {
  const firstOwned = characters[0];
  const initialLvlIdx = firstOwned
    ? Math.max(0, LEVEL_STEPS.findIndex((lv) => lv >= firstOwned.level))
    : 0;
  const [selectedId, setSelectedId] = useState<string>(
    firstOwned?.id || String(CATALOG_LIST[0]?.id || '')
  );
  const [fromIdx, setFromIdx] = useState(initialLvlIdx);
  const [toIdx, setToIdx] = useState(7); // Nv.90
  const [t1From, setT1From] = useState(Math.min(10, firstOwned?.talents?.[0] || 1));
  const [t1To, setT1To] = useState(9);
  const [t2From, setT2From] = useState(Math.min(10, firstOwned?.talents?.[1] || 1));
  const [t2To, setT2To] = useState(9);
  const [t3From, setT3From] = useState(Math.min(10, firstOwned?.talents?.[2] || 1));
  const [t3To, setT3To] = useState(10);
  const [liveCatalog, setLiveCatalog] = useState<
    Array<{ id: string; name: string; rank: number; avatarUrl: string }>
  >([]);

  // Puxa catálogo AO VIVO (inclui lançamentos Day-1 como Anastasya, Danica, Alyosha para pré-farm!)
  useEffect(() => {
    let active = true;
    fetch('/api/catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.avatars)) {
          setLiveCatalog(data.avatars);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const mergedCatalog = useMemo(() => {
    const map = new Map<string, { id: string; name: string; rank: number; avatarUrl: string }>();
    for (const c of CATALOG_LIST) {
      map.set(String(c.id), {
        id: String(c.id),
        name: c.name,
        rank: c.rank || 4,
        avatarUrl: enkaAsset(c.icon)
      });
    }
    for (const c of liveCatalog) {
      map.set(c.id, c);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.rank - a.rank || a.name.localeCompare(b.name, 'pt-BR')
    );
  }, [liveCatalog]);

  const selectedOwned = characters.find((c) => c.id === selectedId);
  const selectedCat = mergedCatalog.find((c) => c.id === selectedId);
  const displayName = selectedOwned?.name || selectedCat?.name || 'Personagem';
  const displayAvatar = selectedOwned?.avatarUrl || selectedCat?.avatarUrl || '';

  const totals = useMemo(() => {
    const lo = Math.min(fromIdx, toIdx);
    const hi = Math.max(fromIdx, toIdx);
    const wits = Math.max(0, HERO_WITS_AT[hi] - HERO_WITS_AT[lo]);
    const boss = Math.max(0, BOSS_MATS_AT[hi] - BOSS_MATS_AT[lo]);
    const local = Math.max(0, LOCAL_SPEC_AT[hi] - LOCAL_SPEC_AT[lo]);
    const moraLvl = Math.max(0, MORA_LVL_AT[hi] - MORA_LVL_AT[lo]);

    const sumTalent = (arr: number[]) =>
      Math.max(0, arr[Math.max(t1From, t1To)] - arr[Math.min(t1From, t1To)]) +
      Math.max(0, arr[Math.max(t2From, t2To)] - arr[Math.min(t2From, t2To)]) +
      Math.max(0, arr[Math.max(t3From, t3To)] - arr[Math.min(t3From, t3To)]);

    const mora = moraLvl + sumTalent(TALENT_MORA);
    const goldBooks = sumTalent(TALENT_BOOKS_GOLD);
    const weekly = sumTalent(TALENT_WEEKLY);
    const crowns = sumTalent(TALENT_CROWNS);

    // Estimativa realista de Resina (180 resina/dia)
    const resinNeeded =
      Math.ceil(wits / 4.5) * 20 +
      Math.ceil(mora / 60_000) * 20 +
      Math.ceil(boss / 2.5) * 40 +
      Math.ceil(goldBooks / 2) * 20;
    const daysNeeded = Math.max(1, Math.ceil(resinNeeded / 180));

    return { wits, boss, local, mora, goldBooks, weekly, crowns, resinNeeded, daysNeeded };
  }, [fromIdx, toIdx, t1From, t1To, t2From, t2To, t3From, t3To]);

  return (
    <section className="nexus-celestial-card space-y-5 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {displayAvatar && (
            <img
              src={displayAvatar}
              alt={displayName}
              className="h-12 w-12 rounded-full border-2 border-amber-300/50 object-cover"
            />
          )}
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
              <Calculator className="h-4 w-4 text-amber-300" />
              Calculadora de Ascensão — {displayName}
            </h3>
            <p className="text-xs text-slate-400">
              Estimativa exata de Mora, EXP, Chefes, Livros e dias de Resina.
            </p>
          </div>
        </div>

        <select
          value={selectedId}
          onChange={(e) => {
            const id = e.target.value;
            setSelectedId(id);
            const owned = characters.find((c) => c.id === id);
            if (owned) {
              const idx = LEVEL_STEPS.findIndex((lv) => lv >= owned.level);
              setFromIdx(idx >= 0 ? idx : 0);
              if (owned.talents) {
                setT1From(Math.min(10, owned.talents[0] || 1));
                setT2From(Math.min(10, owned.talents[1] || 1));
                setT3From(Math.min(10, owned.talents[2] || 1));
              }
            } else {
              setFromIdx(0);
              setT1From(1);
              setT2From(1);
              setT3From(1);
            }
          }}
          className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs font-semibold text-white"
        >
          {mergedCatalog.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.rank}★){characters.some((o) => o.id === c.id) ? ' · Na conta' : ' · Pré-farm'}
            </option>
          ))}
        </select>
      </div>

      {/* Controles de Nível e Talentos */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-black/30 p-3">
          <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
            Nível Atual → Alvo
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={fromIdx}
              onChange={(e) => setFromIdx(Number(e.target.value))}
              className="w-full rounded-lg border border-white/10 bg-black/50 px-2 py-1 text-xs text-white"
            >
              {LEVEL_STEPS.map((lv, i) => (
                <option key={lv} value={i}>
                  Nv.{lv}
                </option>
              ))}
            </select>
            <span className="text-slate-400">→</span>
            <select
              value={toIdx}
              onChange={(e) => setToIdx(Number(e.target.value))}
              className="w-full rounded-lg border border-white/10 bg-black/50 px-2 py-1 text-xs text-white"
            >
              {LEVEL_STEPS.map((lv, i) => (
                <option key={lv} value={i}>
                  Nv.{lv}
                </option>
              ))}
            </select>
          </div>
        </div>

        {(
          [
            { label: 'Ataque Normal', f: t1From, sf: setT1From, t: t1To, st: setT1To },
            { label: 'Skill (E)', f: t2From, sf: setT2From, t: t2To, st: setT2To },
            { label: 'Supremo (Q)', f: t3From, sf: setT3From, t: t3To, st: setT3To }
          ] as const
        ).map((row) => (
          <div key={row.label} className="rounded-xl border border-white/10 bg-black/30 p-3">
            <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
              {row.label}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={10}
                value={row.f}
                onChange={(e) => row.sf(Math.max(1, Math.min(10, Number(e.target.value))))}
                className="w-full rounded-lg border border-white/10 bg-black/50 px-2 py-1 text-center font-mono text-xs text-white"
              />
              <span className="text-slate-400">→</span>
              <input
                type="number"
                min={1}
                max={10}
                value={row.t}
                onChange={(e) => row.st(Math.max(1, Math.min(10, Number(e.target.value))))}
                className="w-full rounded-lg border border-white/10 bg-black/50 px-2 py-1 text-center font-mono text-xs text-white"
              />
            </div>
          </div>
        ))}
      </div>

      {/* Resultado Visual com Ícones Oficiais do Genshin */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {[
          {
            label: 'Mora',
            value: totals.mora.toLocaleString('pt-BR'),
            icon: 'https://enka.network/ui/UI_ItemIcon_202.png'
          },
          {
            label: 'EXP do Herói',
            value: `${totals.wits}`,
            icon: 'https://enka.network/ui/UI_ItemIcon_104003.png'
          },
          {
            label: 'Chefe Mundial',
            value: `${totals.boss}`,
            icon: 'https://enka.network/ui/UI_ItemIcon_113001.png'
          },
          {
            label: 'Espec. Local',
            value: `${totals.local}`,
            icon: 'https://enka.network/ui/UI_ItemIcon_100024.png'
          },
          {
            label: 'Livros Dourados',
            value: `${totals.goldBooks}`,
            icon: 'https://enka.network/ui/UI_ItemIcon_104303.png'
          },
          {
            label: 'Coroas / Semanal',
            value: `${totals.crowns} · ${totals.weekly}`,
            icon: 'https://enka.network/ui/UI_ItemIcon_104319.png'
          }
        ].map((item) => (
          <div
            key={item.label}
            className="flex flex-col items-center rounded-xl border border-white/10 bg-black/35 p-3 text-center"
          >
            <img src={item.icon} alt={item.label} className="h-9 w-9 object-contain" />
            <div className="mt-1.5 font-mono text-sm font-extrabold text-white">{item.value}</div>
            <div className="text-[10px] text-slate-400">{item.label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-2.5 text-xs">
        <span className="flex items-center gap-1.5 font-semibold text-amber-200">
          <Sparkles className="h-3.5 w-3.5" />
          Resina estimada: <strong>{totals.resinNeeded.toLocaleString('pt-BR')}</strong>
        </span>
        <span className="font-mono font-bold text-white">
          ≈ {totals.daysNeeded} {totals.daysNeeded === 1 ? 'dia' : 'dias'} de farm
        </span>
      </div>
    </section>
  );
}
