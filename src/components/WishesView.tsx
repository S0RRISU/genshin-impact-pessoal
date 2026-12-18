'use client';

import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2
} from 'lucide-react';
import { enkaAsset } from '@/lib/assets';
import yattaAvatars from '@/lib/enka-store/yatta-avatar-pt.json';
import yattaWeapons from '@/lib/enka-store/yatta-weapon-pt.json';
import type { WishBanner, WishEntry } from '@/types/nexus';

interface CatalogIconEntry {
  name: string;
  icon: string;
}

const ITEM_ICON_BY_NAME = (() => {
  const map = new Map<string, string>();
  const avatars = Object.values(
    (yattaAvatars as unknown as { data: { items: Record<string, CatalogIconEntry> } }).data.items
  );
  for (const a of avatars) {
    if (a.name && a.icon) map.set(a.name.toLowerCase(), enkaAsset(a.icon));
  }
  const weapons = Object.values(
    (yattaWeapons as unknown as { data: { items: Record<string, CatalogIconEntry> } }).data.items
  );
  for (const w of weapons) {
    if (w.name && w.icon) map.set(w.name.toLowerCase(), enkaAsset(w.icon));
  }
  return map;
})();

const POWERSHELL_CMD =
  'Set-ExecutionPolicy Bypass -Scope Process -Force; [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072; iex "&{$((irm https://gist.githubusercontent.com/MadeBaruna/1d75c1d37d19eca71591ec8a31178235/raw/getlink.ps1))}"';

function getSinglePullFiveStarProb(nextPullIndex: number, isWeapon: boolean): number {
  const maxPity = isWeapon ? 80 : 90;
  const softStart = isWeapon ? 63 : 74;
  const base = isWeapon ? 0.007 : 0.006;
  const step = isWeapon ? 0.07 : 0.06;
  if (nextPullIndex >= maxPity) return 1;
  if (nextPullIndex < softStart) return base;
  return Math.min(1, base + (nextPullIndex - softStart + 1) * step);
}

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
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [showImporter, setShowImporter] = useState(false);
  const [rarityFilter, setRarityFilter] = useState<'all' | '5' | '4'>('5');

  const list = wishes[activeBanner] || [];
  const isWeapon = activeBanner === 'weapon';
  const maxPity = isWeapon ? 80 : 90;
  const softStart = isWeapon ? 63 : 74;
  const pity = calculatePity(list);
  const pct = Math.min(100, Math.round((pity.since5 / maxPity) * 100));
  const remaining = Math.max(0, maxPity - pity.since5);
  const inSoftPity = pity.since5 >= softStart;
  const nextPullProb = (getSinglePullFiveStarProb(pity.since5 + 1, isWeapon) * 100).toFixed(1);

  // Calcula automaticamente se o próximo 5★ no banner de Personagem é Garantido ou 50/50 pelo histórico real!
  const STANDARD_FIVE_STARS = new Set([
    'diluc',
    'jean',
    'mona',
    'qiqi',
    'keqing',
    'tighnari',
    'dehya',
    'yumemizuki mizuki',
    'mizuki'
  ]);
  const lastFiveStar = list.find((i) => i.rarity === 5);
  const autoGuaranteed =
    activeBanner === 'character' && lastFiveStar
      ? STANDARD_FIVE_STARS.has(lastFiveStar.name.toLowerCase())
      : guaranteed[activeBanner];

  const visibleHistory = useMemo(() => {
    if (rarityFilter === '5') return list.filter((i) => i.rarity === 5);
    if (rarityFilter === '4') return list.filter((i) => i.rarity === 4);
    return list.slice(0, 80);
  }, [list, rarityFilter]);

  const handleCopyCmd = () => {
    navigator.clipboard?.writeText(POWERSHELL_CMD).catch(() => {});
    setCopiedCmd(true);
    window.setTimeout(() => setCopiedCmd(false), 2000);
  };

  const handleImportRealHistory = async () => {
    if (!importUrl.trim()) return;
    setImporting(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      const res = await fetch('/api/wish-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: importUrl.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao importar histórico.');
      const imported = data.wishes as Record<WishBanner, WishEntry[]>;
      (['character', 'weapon', 'standard'] as WishBanner[]).forEach((b) => {
        if (imported[b]?.length > 0) {
          onClearBanner(b);
          onAddWish(b, imported[b]);
        }
      });
      setImportSuccess(`${data.totalImported} desejos reais importados com sucesso!`);
      setImportUrl('');
      setShowImporter(false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Erro ao importar.');
    } finally {
      setImporting(false);
    }
  };

  const bannerLabels: Array<{ key: WishBanner; label: string }> = [
    { key: 'character', label: 'Personagem' },
    { key: 'weapon', label: 'Armas' },
    { key: 'standard', label: 'Mochileiro' }
  ];

  return (
    <div className="space-y-5">
      {/* Cabeçalho limpo + Seletor de Banner + Botão Importar */}
      <section className="nexus-celestial-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
              <Sparkles className="h-5 w-5 text-amber-300" />
              Desejos &amp; Pity
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Acompanhe seu Pity real, garantido e histórico de 5★ e 4★.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full border border-white/10 bg-black/40 p-1">
              {bannerLabels.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => onChangeBanner(b.key)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    activeBanner === b.key
                      ? 'bg-[#F3EFE7] text-[#050811]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowImporter((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/45 bg-amber-400/15 px-4 py-2 text-xs font-bold text-amber-100 transition hover:bg-amber-400/25"
            >
              <Download className="h-3.5 w-3.5" />
              Importar do Jogo
            </button>
          </div>
        </div>

        {/* Painel do Importador Direto de Desejos (getGachaLog — sem Paimon.moe!) */}
        {showImporter && (
          <div className="mt-4 space-y-3 rounded-2xl border border-amber-300/25 bg-black/45 p-4">
            <div className="text-xs font-bold text-amber-200">
              Importador Direto do Histórico Oficial (PC / Mobile)
            </div>
            <ol className="list-decimal space-y-1 pl-4 text-xs text-slate-300">
              <li>Abra o Genshin Impact e entre na tela <strong>Histórico de Desejos</strong>.</li>
              <li>
                No PC, abra o <strong>PowerShell</strong> e cole o comando abaixo — ele copia seu link oficial automaticamente:
              </li>
            </ol>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/60 p-2">
              <code className="flex-1 truncate font-mono text-[10px] text-sky-200">
                {POWERSHELL_CMD}
              </code>
              <button
                type="button"
                onClick={handleCopyCmd}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                {copiedCmd ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCmd ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                placeholder="Cole aqui o link oficial (https://...getGachaLog?authkey=...)"
                className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
              />
              <button
                type="button"
                disabled={importing || !importUrl.trim()}
                onClick={handleImportRealHistory}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-300 px-5 py-2 text-xs font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
              >
                {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {importing ? 'Importando...' : 'Importar'}
              </button>
            </div>
            {importError && <p className="text-xs text-rose-300">{importError}</p>}
          </div>
        )}

        {importSuccess && (
          <div className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200">
            {importSuccess}
          </div>
        )}

        {/* Geometria Circular: Anel Radial de Pity 5★ + Status Limpo */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="flex items-center gap-5 rounded-2xl border border-white/10 bg-black/35 p-4 md:col-span-5">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg viewBox="0 0 96 96" className="h-24 w-24 -rotate-90">
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="7"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke={inSoftPity ? '#fbbf24' : '#38bdf8'}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={`${(2 * Math.PI * 40).toFixed(1)}`}
                  strokeDashoffset={`${((1 - pct / 100) * 2 * Math.PI * 40).toFixed(1)}`}
                />
              </svg>
              <div className="absolute text-center">
                <div className="font-mono text-2xl font-black text-white">{pity.since5}</div>
                <div className="text-[10px] text-slate-400">de {maxPity}</div>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-200">
                Pity 5★ Atual
              </div>
              <div className="text-sm font-semibold text-white">
                Faltam no máx. <span className="font-mono text-amber-300">{remaining}</span> tiros
              </div>
              <div className="text-xs text-slate-400">
                Chance próximo tiro: <span className="font-mono text-sky-200">{nextPullProb}%</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:col-span-7">
            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-black/35 p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Pity 4★
              </span>
              <div className="mt-2 font-mono text-3xl font-black text-purple-200">
                {pity.since4}
                <span className="text-sm font-normal text-slate-400">/10</span>
              </div>
              <span className="mt-1 text-[11px] text-slate-400">
                Total registrado: {pity.total} tiros
              </span>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-black/35 p-4 text-left">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Próximo 5★
                </span>
                <ShieldCheck
                  className={`h-4 w-4 ${autoGuaranteed ? 'text-emerald-300' : 'text-slate-400'}`}
                />
              </div>
              <div
                className={`mt-2 font-display text-xl font-extrabold ${
                  autoGuaranteed ? 'text-emerald-300' : 'text-amber-200'
                }`}
              >
                {list.length === 0
                  ? '—'
                  : autoGuaranteed
                    ? 'Garantido'
                    : '50/50'}
              </div>
              <span className="mt-1 text-[11px] text-slate-400">
                {lastFiveStar
                  ? `Último 5★: ${lastFiveStar.name}`
                  : 'Calculado pelo histórico'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Histórico Real com Imagens Oficiais de Personagens e Armas */}
      <section className="nexus-glass rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-white">
            Histórico de Conquistas
          </h3>
          <div className="flex items-center gap-2">
            {(
              [
                { k: '5', label: '5★' },
                { k: '4', label: '4★' },
                { k: 'all', label: 'Todos' }
              ] as const
            ).map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setRarityFilter(f.k)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  rarityFilter === f.k
                    ? 'bg-amber-300 text-slate-950'
                    : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
            {list.length > 0 && (
              <button
                type="button"
                onClick={() => onClearBanner(activeBanner)}
                title="Limpar banner"
                className="rounded-full border border-white/10 p-1.5 text-slate-400 hover:border-rose-400/50 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {visibleHistory.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-black/25 p-8 text-center text-xs text-slate-400">
            Nenhum desejo importado neste banner ainda. Clique em{' '}
            <strong className="text-amber-200">Importar do Jogo</strong> acima para carregar seu histórico real com imagens.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleHistory.map((item) => {
              const iconUrl = ITEM_ICON_BY_NAME.get(item.name.toLowerCase());
              const isFive = item.rarity === 5;
              const isFour = item.rarity === 4;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-3 rounded-2xl border p-3 ${
                    isFive
                      ? 'border-amber-300/45 bg-amber-500/10'
                      : isFour
                        ? 'border-purple-400/30 bg-purple-500/10'
                        : 'border-white/10 bg-black/30'
                  }`}
                >
                  {iconUrl ? (
                    <img
                      src={iconUrl}
                      alt={item.name}
                      className="h-11 w-11 shrink-0 rounded-xl bg-black/50 p-0.5 object-contain"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/50 font-mono text-xs font-bold text-amber-200">
                      {item.rarity}★
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-white">{item.name}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400">{item.date}</div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`font-mono text-xs font-extrabold ${
                        isFive
                          ? 'text-amber-300'
                          : isFour
                            ? 'text-purple-200'
                            : 'text-slate-400'
                      }`}
                    >
                      {isFive ? `Pity ${item.pity}` : `${item.rarity}★`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
