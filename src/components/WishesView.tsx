'use client';

import { useState, type FormEvent } from 'react';
import { ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import type { WishBanner, WishEntry } from '@/types/nexus';

interface WishesViewProps {
  activeBanner: WishBanner;
  onChangeBanner: (b: WishBanner) => void;
  wishes: Record<WishBanner, WishEntry[]>;
  guaranteed: Record<WishBanner, boolean>;
  onToggleGuaranteed: (b: WishBanner) => void;
  onAddWish: (banner: WishBanner, entries: WishEntry[]) => void;
  onClearBanner: (banner: WishBanner) => void;
}

export function calculatePity(list: WishEntry[]) {
  let since5 = 0;
  let since4 = 0;
  for (const item of list) {
    if (item.rarity === 5) break;
    since5 += 1;
  }
  for (const item of list) {
    if (item.rarity >= 4) break;
    since4 += 1;
  }
  return { since5, since4, total: list.length };
}

export function WishesView({
  activeBanner,
  onChangeBanner,
  wishes,
  guaranteed,
  onToggleGuaranteed,
  onAddWish,
  onClearBanner
}: WishesViewProps) {
  const [itemName, setItemName] = useState('');
  const [rarity, setRarity] = useState<3 | 4 | 5>(5);
  const [pityNum, setPityNum] = useState(1);

  const list = wishes[activeBanner] || [];
  const maxPity = activeBanner === 'weapon' ? 80 : 90;
  const softStart = activeBanner === 'weapon' ? 63 : 74;
  const pity = calculatePity(list);
  const pct = Math.min(100, Math.round((pity.since5 / maxPity) * 100));
  const inSoftPity = pity.since5 >= softStart;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    const today = new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit'
    });
    onAddWish(activeBanner, [
      {
        id: `w_${Date.now()}`,
        name: itemName.trim(),
        rarity,
        pity: pityNum,
        date: today
      }
    ]);
    setItemName('');
  };

  const quickPull = (mode: 1 | 4 | 10) => {
    const today = new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit'
    });
    if (mode === 1) {
      onAddWish(activeBanner, [
        { id: `w_${Date.now()}`, name: 'Item 3★', rarity: 3, pity: 1, date: today }
      ]);
      return;
    }
    if (mode === 4) {
      onAddWish(activeBanner, [
        {
          id: `w_${Date.now()}`,
          name: 'Personagem / Arma 4★',
          rarity: 4,
          pity: pity.since4 + 1,
          date: today
        }
      ]);
      return;
    }
    const batch: WishEntry[] = [];
    for (let i = 0; i < 9; i++) {
      batch.push({
        id: `w_${Date.now()}_${i}`,
        name: 'Item 3★',
        rarity: 3,
        pity: 1,
        date: today
      });
    }
    batch.unshift({
      id: `w_${Date.now()}_4`,
      name: 'Garantido 4★ (Multi)',
      rarity: 4,
      pity: 10,
      date: today
    });
    onAddWish(activeBanner, batch);
  };

  return (
    <div className="nexus-glass rounded-2xl p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Sparkles className="h-5 w-5 text-amber-300" />
            Contador de Desejos &amp; Pity
          </h2>
          <p className="text-xs text-slate-400">
            Controle de pity 5★/4★, 50/50 garantido e histórico salvo automaticamente no navegador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['character', 'Evento Personagem'],
              ['weapon', 'Armas'],
              ['standard', 'Mochileiro']
            ] as Array<[WishBanner, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onChangeBanner(key)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                activeBanner === key
                  ? 'border-sky-400 bg-sky-500/20 text-white'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Painel de Pity */}
      <div className="mb-4 rounded-xl border border-white/10 bg-black/30 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-300">
              Pity 5★:{' '}
              <strong className="font-mono text-base text-amber-300">
                {pity.since5} / {maxPity}
              </strong>
            </span>
            {inSoftPity && (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                Soft Pity Ativo!
              </span>
            )}
            <button
              type="button"
              onClick={() => onToggleGuaranteed(activeBanner)}
              className={`flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                guaranteed[activeBanner]
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/15 bg-white/5 text-slate-400'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {guaranteed[activeBanner] ? 'Próximo 5★: Garantido' : 'Status: 50/50'}
            </button>
          </div>
          <span className="text-slate-400">
            Pity 4★: <strong className="text-purple-300">{pity.since4}/10</strong> · Total:{' '}
            <strong className="text-white">{pity.total}</strong>
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg, #38bdf8, #a855f7, #f59e0b)'
            }}
          />
        </div>
      </div>

      {/* Formulário de Registro */}
      <form
        onSubmit={handleSubmit}
        className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-12"
      >
        <input
          type="text"
          value={itemName}
          onChange={(e) => setItemName(e.target.value)}
          placeholder="Nome do personagem ou arma obtida..."
          required
          className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white md:col-span-6"
        />
        <select
          value={rarity}
          onChange={(e) => setRarity(Number(e.target.value) as 3 | 4 | 5)}
          className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white md:col-span-2"
        >
          <option value={5}>5★ Dourado</option>
          <option value={4}>4★ Roxo</option>
          <option value={3}>3★ Azul</option>
        </select>
        <input
          type="number"
          min={1}
          max={90}
          value={pityNum}
          onChange={(e) => setPityNum(Number(e.target.value))}
          title="Pity do pull"
          className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white md:col-span-2"
        />
        <button
          type="submit"
          className="rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300 md:col-span-2"
        >
          Registrar
        </button>
      </form>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Atalhos:</span>
          <button
            type="button"
            onClick={() => quickPull(1)}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-200 hover:bg-white/10"
          >
            +1 Pull 3★
          </button>
          <button
            type="button"
            onClick={() => quickPull(4)}
            className="rounded-lg border border-purple-400/30 bg-purple-500/15 px-2.5 py-1 text-purple-200 hover:bg-purple-500/25"
          >
            +1 Pull 4★
          </button>
          <button
            type="button"
            onClick={() => quickPull(10)}
            className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-sky-200 hover:bg-sky-500/25"
          >
            +10 Pulls
          </button>
        </div>

        <button
          type="button"
          onClick={() => onClearBanner(activeBanner)}
          className="flex items-center gap-1 text-xs text-rose-300 hover:underline"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Limpar este banner
        </button>
      </div>

      {/* Histórico */}
      <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
        {list.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
            Nenhum desejo registrado neste banner ainda.
          </p>
        ) : (
          list.slice(0, 50).map((w) => (
            <div
              key={w.id}
              className={`flex items-center justify-between rounded-xl border-l-4 px-3 py-2 text-xs ${
                w.rarity === 5
                  ? 'border-l-amber-400 bg-amber-500/10 text-amber-100'
                  : w.rarity === 4
                    ? 'border-l-purple-400 bg-purple-500/10 text-purple-100'
                    : 'border-l-sky-400 bg-white/5 text-slate-300'
              }`}
            >
              <span>
                <strong className="mr-1.5 font-mono">{w.rarity}★</strong>
                {w.name}
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {w.date} · Pity {w.pity}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
