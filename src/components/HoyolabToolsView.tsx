'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  ExternalLink,
  Flame,
  Gift,
  KeyRound,
  Shield,
  Sparkles,
  Swords,
  Theater,
  Trophy,
  Users,
  Wallet
} from 'lucide-react';
import { AnimatedRing } from '@/components/AnimatedRing';
import { supabase } from '@/lib/supabase';
import type {
  HoyolabAbyssData,
  HoyolabCheckinData,
  HoyolabDiaryData,
  HoyolabStygianData,
  HoyolabTheaterData
} from '@/lib/hoyolab-server';

export type ToolSubTab = 'checkin' | 'diary' | 'abyss' | 'theater' | 'stygian' | 'links';

interface HoyolabToolsViewProps {
  uid?: string;
  activeTab: ToolSubTab;
  onOpenSyncModal: (mode?: 'uid' | 'cookies' | 'json') => void;
}

const OFFICIAL_LINKS = [
  {
    title: 'Mapa Interativo',
    desc: 'Baús, Oculi e rotas de farm.',
    href: 'https://act.hoyolab.com/ys/app/interactive-map/index.html?lang=pt-pt',
    accent: 'text-sky-300 border-sky-400/25 hover:border-sky-300/50',
    glow: 'from-sky-500/15 via-transparent to-transparent'
  },
  {
    title: 'Check-in Mensal',
    desc: 'Resgate diário pelo navegador.',
    href: 'https://act.hoyolab.com/ys/event/signin-sea-v3/index.html?act_id=e202102251931481&lang=pt-pt',
    accent: 'text-amber-300 border-amber-400/25 hover:border-amber-300/50',
    glow: 'from-amber-500/15 via-transparent to-transparent'
  },
  {
    title: 'Resgatar Códigos',
    desc: 'Ative códigos de Gemas.',
    href: 'https://genshin.hoyoverse.com/pt/gift',
    accent: 'text-emerald-300 border-emerald-400/25 hover:border-emerald-300/50',
    glow: 'from-emerald-500/15 via-transparent to-transparent'
  },
  {
    title: 'Enciclopédia',
    desc: 'Personagens, armas e inimigos.',
    href: 'https://wiki.hoyolab.com/pc/genshin/home?lang=pt-pt',
    accent: 'text-violet-300 border-violet-400/25 hover:border-violet-300/50',
    glow: 'from-violet-500/15 via-transparent to-transparent'
  },
  {
    title: 'Simulador de Times',
    desc: 'Teste e compartilhe equipes.',
    href: 'https://act.hoyolab.com/ys/event/calculator-sea/index.html?lang=pt-pt',
    accent: 'text-rose-300 border-rose-400/25 hover:border-rose-300/50',
    glow: 'from-rose-500/15 via-transparent to-transparent'
  },
  {
    title: 'Plaza do TCG',
    desc: 'Decks e cartas do Chamado Sagrado.',
    href: 'https://act.hoyolab.com/ys/event/bbs-lineup-q-sea/index.html?lang=pt-pt',
    accent: 'text-cyan-300 border-cyan-400/25 hover:border-cyan-300/50',
    glow: 'from-cyan-500/15 via-transparent to-transparent'
  }
];

const MONTH_NAMES = [
  '',
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro'
];

const THEATER_DIFF: Record<number, string> = {
  1: 'Fácil',
  2: 'Normal',
  3: 'Difícil',
  4: 'Visionário',
  5: 'Lunar'
};

const STYGIAN_DIFF: Record<number, string> = {
  1: 'Normal',
  2: 'Avançado',
  3: 'Difícil',
  4: 'Ameaçador',
  5: 'Destemido',
  6: 'Implacável'
};

const CATEGORY_COLORS = [
  '#38bdf8',
  '#f59e0b',
  '#a78bfa',
  '#34d399',
  '#fb7185',
  '#f97316',
  '#94a3b8'
];

function fmt(n: number): string {
  return n.toLocaleString('pt-BR');
}

function fmtDate(epoch: number): string {
  if (!epoch) return '—';
  return new Date(epoch * 1000).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function fmtDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function HoyolabToolsView({ activeTab, onOpenSyncModal }: HoyolabToolsViewProps) {
  const [loading, setLoading] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [checkin, setCheckin] = useState<HoyolabCheckinData | null>(null);
  const [diary, setDiary] = useState<HoyolabDiaryData | null>(null);
  const [abyss, setAbyss] = useState<HoyolabAbyssData | null>(null);
  const [theater, setTheater] = useState<HoyolabTheaterData | null>(null);
  const [stygian, setStygian] = useState<HoyolabStygianData | null>(null);
  const [toolErrors, setToolErrors] = useState<Record<string, string | undefined>>({});

  const [selectedMonth, setSelectedMonth] = useState(0);
  const [abyssSchedule, setAbyssSchedule] = useState<1 | 2>(1);
  const [claiming, setClaiming] = useState(false);
  const [claimMessage, setClaimMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const getToken = useCallback(async () => {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  }, []);

  const loadAll = useCallback(
    async (month = selectedMonth, schedule = abyssSchedule) => {
      setLoading(true);
      setGlobalError(null);
      try {
        const token = await getToken();
        if (!token) {
          setNeedsAuth(true);
          setLoading(false);
          return;
        }
        const res = await fetch(
          `/api/hoyolab-tools?tool=all&month=${month}&schedule=${schedule}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store'
          }
        );
        const json = await res.json();
        if (res.status === 401 || json.needsAuth) {
          setNeedsAuth(true);
          setLoading(false);
          return;
        }
        if (!res.ok) {
          setGlobalError(json.error || 'Erro ao carregar os dados.');
          setLoading(false);
          return;
        }
        setNeedsAuth(false);
        setCheckin(json.checkin || null);
        setDiary(json.diary || null);
        setAbyss(json.abyss || null);
        setTheater(json.theater || null);
        setStygian(json.stygian || null);
        setToolErrors(json.errors || {});
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : 'Falha ao carregar os dados.');
      } finally {
        setLoading(false);
      }
    },
    [abyssSchedule, getToken, selectedMonth]
  );

  useEffect(() => {
    void loadAll(0, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChangeDiaryMonth = async (month: number) => {
    setSelectedMonth(month);
    const token = await getToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/hoyolab-tools?tool=diary&month=${month}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const json = await res.json();
      if (json.diary) setDiary(json.diary);
      if (json.error) setToolErrors((p) => ({ ...p, diary: json.error }));
    } finally {
      setLoading(false);
    }
  };

  const handleChangeAbyssSchedule = async (schedule: 1 | 2) => {
    setAbyssSchedule(schedule);
    const token = await getToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/hoyolab-tools?tool=abyss&schedule=${schedule}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const json = await res.json();
      if (json.abyss) setAbyss(json.abyss);
      if (json.error) setToolErrors((p) => ({ ...p, abyss: json.error }));
    } finally {
      setLoading(false);
    }
  };

  const handleClaimCheckin = async () => {
    setClaiming(true);
    setClaimMessage(null);
    try {
      const token = await getToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      const res = await fetch('/api/hoyolab-tools', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ action: 'checkin' })
      });
      const json = await res.json();
      if (json.checkin) setCheckin(json.checkin);
      setClaimMessage({
        text: json.message || json.error || 'Concluído.',
        ok: Boolean(json.claimed || json.alreadySigned)
      });
    } catch (err) {
      setClaimMessage({
        text: err instanceof Error ? err.message : 'Erro ao resgatar.',
        ok: false
      });
    } finally {
      setClaiming(false);
    }
  };

  if (needsAuth && activeTab !== 'links') {
    return (
      <section className="nexus-celestial-card flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-black/40 text-amber-300">
          <KeyRound className="h-5 w-5" />
        </div>
        <h3 className="font-display text-lg font-bold text-white">Sincronize sua conta</h3>
        <p className="mt-1 max-w-sm text-xs text-slate-400">
          Conecte sua conta para ver Diário, Check-in, Abismo, Teatro e Confronto.
        </p>
        <button
          type="button"
          onClick={() => onOpenSyncModal('cookies')}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#F3EFE7] px-5 py-2 text-xs font-bold text-[#060608] transition hover:bg-white"
        >
          <KeyRound className="h-3.5 w-3.5" />
          Conectar Conta
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {globalError && !needsAuth && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {globalError}
        </div>
      )}

      {/* ==================== CHECK-IN ==================== */}
      {activeTab === 'checkin' && (
        <section className="nexus-celestial-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-amber-400/10 blur-3xl" />
          {toolErrors.checkin && !checkin ? (
            <p className="text-xs text-amber-200">{toolErrors.checkin}</p>
          ) : checkin ? (
            <div className="relative space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <AnimatedRing
                    percent={Math.min(100, (checkin.totalSignDay / Math.max(1, checkin.awards.length)) * 100)}
                    size={56}
                    strokeWidth={4.5}
                    color="#fbbf24"
                  >
                    <span className="font-mono text-xs font-extrabold text-white">
                      {checkin.totalSignDay}
                    </span>
                  </AnimatedRing>
                  <div>
                    <h3 className="flex items-center gap-2 font-display text-lg font-extrabold text-white">
                      <Gift className="h-4 w-4 text-amber-300" />
                      Check-in · {MONTH_NAMES[checkin.month] || `Mês ${checkin.month}`}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {checkin.totalSignDay} de {checkin.awards.length} dias resgatados
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleClaimCheckin()}
                  disabled={claiming || checkin.isSign}
                  className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-bold transition ${
                    checkin.isSign
                      ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                      : 'bg-[#F3EFE7] text-[#060608] hover:bg-white'
                  } disabled:opacity-80`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {checkin.isSign
                    ? 'Feito hoje'
                    : claiming
                      ? 'Resgatando...'
                      : 'Resgatar hoje'}
                </button>
              </div>

              {claimMessage && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    claimMessage.ok
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <span>{claimMessage.text}</span>
                  {!claimMessage.ok && (
                    <a
                      href="https://act.hoyolab.com/ys/event/signin-sea-v3/index.html?act_id=e202102251931481&lang=pt-pt"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-3 py-1 text-[11px] font-bold text-[#060608] hover:bg-amber-200"
                    >
                      Abrir Check-in Oficial →
                    </a>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-8">
                {checkin.awards.map((award, aIdx) => {
                  const claimed = award.day <= checkin.totalSignDay;
                  const isNext = !checkin.isSign && award.day === checkin.totalSignDay + 1;
                  return (
                    <div
                      key={`${award.day}-${aIdx}`}
                      className={`group relative flex flex-col items-center rounded-2xl border p-2.5 text-center backdrop-blur-md transition ${
                        claimed
                          ? 'border-emerald-400/25 bg-emerald-950/25'
                          : isNext
                            ? 'border-amber-300/70 bg-amber-500/15 shadow-[0_0_24px_rgba(251,191,36,0.18)]'
                            : 'border-white/10 bg-black/35 hover:border-white/25'
                      }`}
                    >
                      <span className="self-start font-mono text-[10px] font-semibold text-slate-400">
                        D{award.day}
                      </span>
                      {award.icon && (
                        <img
                          src={award.icon}
                          alt={award.name}
                          className="my-1.5 h-10 w-10 object-contain transition group-hover:scale-105"
                        />
                      )}
                      <span className="font-mono text-[11px] font-bold text-white">
                        ×{award.cnt}
                      </span>
                      <span className="line-clamp-1 text-[9px] text-slate-400">{award.name}</span>
                      {claimed && (
                        <CheckCircle2 className="absolute right-2 top-2 h-3.5 w-3.5 text-emerald-400" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-400">Carregando...</p>
          )}
        </section>
      )}

      {/* ==================== DIÁRIO ==================== */}
      {activeTab === 'diary' && (
        <section className="nexus-celestial-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
          <div className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-sky-500/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-24 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />
          {toolErrors.diary && !diary ? (
            <p className="text-xs text-amber-200">{toolErrors.diary}</p>
          ) : diary ? (
            <div className="relative space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-lg font-extrabold text-white">
                    <Wallet className="h-4 w-4 text-sky-300" />
                    Diário · {MONTH_NAMES[diary.month] || `Mês ${diary.month}`}
                  </h3>
                  <p className="text-xs text-slate-400">Ganhos mensais da conta.</p>
                </div>
                {diary.optionalMonths.length > 0 && (
                  <div className="flex gap-1 rounded-full border border-white/10 bg-black/35 p-1 backdrop-blur-md">
                    {diary.optionalMonths.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => void handleChangeDiaryMonth(m)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          diary.month === m
                            ? 'bg-[#F3EFE7] text-[#060608] shadow-sm'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {MONTH_NAMES[m] || `Mês ${m}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="nexus-glass flex items-center gap-4 rounded-2xl border border-sky-400/25 bg-sky-500/10 p-5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-sky-300/25 bg-sky-400/10">
                    <img
                      src="https://enka.network/ui/UI_ItemIcon_201.png"
                      alt="Gemas Essenciais"
                      className="h-9 w-9 object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-200/80">
                      Gemas Essenciais
                    </div>
                    <div className="font-display text-3xl font-extrabold text-white">
                      {fmt(diary.currentPrimogems)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Hoje +{fmt(diary.dayPrimogems)} · Anterior {fmt(diary.lastPrimogems)}{' '}
                      <span
                        className={
                          diary.primogemsRate >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }
                      >
                        ({diary.primogemsRate >= 0 ? '+' : ''}
                        {diary.primogemsRate}%)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="nexus-glass flex items-center gap-4 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-300/25 bg-amber-400/10">
                    <img
                      src="https://enka.network/ui/UI_ItemIcon_202.png"
                      alt="Mora"
                      className="h-9 w-9 object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/80">
                      Mora
                    </div>
                    <div className="font-display text-3xl font-extrabold text-white">
                      {fmt(diary.currentMora)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Hoje +{fmt(diary.dayMora)} · Anterior {fmt(diary.lastMora)}{' '}
                      <span
                        className={diary.moraRate >= 0 ? 'text-emerald-300' : 'text-rose-300'}
                      >
                        ({diary.moraRate >= 0 ? '+' : ''}
                        {diary.moraRate}%)
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="nexus-glass rounded-2xl p-4 sm:p-5">
                <h4 className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Coins className="h-3.5 w-3.5 text-amber-300" />
                  Origem das Gemas
                </h4>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {diary.groups.map((g, idx) => (
                    <div
                      key={`${g.actionId}-${idx}`}
                      className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.025] p-3"
                    >
                      <AnimatedRing
                        percent={g.percent}
                        size={44}
                        strokeWidth={4}
                        color={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                      >
                        <span className="font-mono text-[10px] font-bold text-white">
                          {g.percent}%
                        </span>
                      </AnimatedRing>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-white">
                          {g.action}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {fmt(g.num)} gemas
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-400">Carregando...</p>
          )}
        </section>
      )}

      {/* ==================== ABISMO ==================== */}
      {activeTab === 'abyss' && (
        <section className="nexus-celestial-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-violet-500/15 blur-3xl" />
          <div className="relative space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-400/40 bg-slate-900 shadow-md">
                  <img
                    src="https://static.wikia.nocookie.net/gensin-impact/images/1/1c/Icon_Abyssal_Star.png"
                    alt="Abismo Espiral"
                    className="h-6 w-6 object-contain"
                  />
                </span>
                <div>
                  <h3 className="font-display text-lg font-extrabold text-white">
                    Abismo Espiral
                  </h3>
                  {abyss && (
                    <p className="text-xs text-slate-400">
                      {fmtDate(abyss.startTime)} — {fmtDate(abyss.endTime)}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex gap-1 rounded-full border border-white/10 bg-black/35 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => void handleChangeAbyssSchedule(1)}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                    abyssSchedule === 1
                      ? 'bg-[#F3EFE7] text-[#060608] shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Atual
                </button>
                <button
                  type="button"
                  onClick={() => void handleChangeAbyssSchedule(2)}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                    abyssSchedule === 2
                      ? 'bg-[#F3EFE7] text-[#060608] shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Anterior
                </button>
              </div>
            </div>

            {toolErrors.abyss && !abyss ? (
              <p className="text-xs text-amber-200">{toolErrors.abyss}</p>
            ) : abyss ? (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="flex items-center gap-3 rounded-2xl border border-amber-300/20 bg-black/35 p-3.5 backdrop-blur-md">
                    <AnimatedRing
                      percent={Math.min(100, (abyss.totalStar / 36) * 100)}
                      size={50}
                      strokeWidth={4.5}
                      color="#fbbf24"
                    >
                      <span className="font-mono text-xs font-extrabold text-white">
                        {abyss.totalStar}
                      </span>
                    </AnimatedRing>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Estrelas
                      </div>
                      <div className="font-display text-lg font-extrabold text-white">
                        {abyss.totalStar}/36
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 backdrop-blur-md">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Andar Máximo
                    </div>
                    <div className="mt-1 font-display text-2xl font-extrabold text-white">
                      {abyss.maxFloor || '—'}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 backdrop-blur-md">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Batalhas
                    </div>
                    <div className="mt-1 font-display text-2xl font-extrabold text-white">
                      {abyss.totalBattleTimes}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 backdrop-blur-md">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Vitórias
                    </div>
                    <div className="mt-1 font-display text-2xl font-extrabold text-emerald-300">
                      {abyss.totalWinTimes}
                    </div>
                  </div>
                </div>

                {/* Recordes */}
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: 'Mais Derrotas', item: abyss.defeatRank[0], icon: Flame, tone: 'text-orange-300' },
                    { label: 'Maior Dano', item: abyss.damageRank[0], icon: Swords, tone: 'text-violet-300' },
                    { label: 'Dano Recebido', item: abyss.takeDamageRank[0], icon: Shield, tone: 'text-sky-300' },
                    { label: 'Mais Supremos', item: abyss.energySkillRank[0], icon: Trophy, tone: 'text-amber-300' }
                  ].map((rec) => {
                    const Icon = rec.icon;
                    if (!rec.item) return null;
                    return (
                      <div
                        key={rec.label}
                        className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/35 p-3 backdrop-blur-md"
                      >
                        {rec.item.avatarIcon && (
                          <img
                            src={rec.item.avatarIcon}
                            alt={rec.label}
                            className={`h-11 w-11 shrink-0 rounded-xl border object-cover ${
                              rec.item.rarity === 5
                                ? 'border-amber-300/45 bg-amber-950/40'
                                : 'border-violet-300/40 bg-violet-950/40'
                            }`}
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
                            <Icon className={`h-3 w-3 ${rec.tone}`} />
                            {rec.label}
                          </div>
                          <div className="font-mono text-base font-extrabold text-white">
                            {fmt(rec.item.value)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Andares */}
                <div className="space-y-3">
                  {abyss.floors.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      Nenhum andar concluído neste ciclo.
                    </p>
                  ) : (
                    abyss.floors
                      .slice()
                      .reverse()
                      .map((fl, fIdx) => (
                        <div
                          key={`${fl.index}-${fIdx}`}
                          className="rounded-2xl border border-white/10 bg-black/30 p-4 backdrop-blur-md"
                        >
                          <div className="mb-3 flex items-center justify-between">
                            <span className="font-display text-sm font-extrabold text-white">
                              Andar {fl.index}
                            </span>
                            <span className="rounded-full border border-amber-300/25 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-200">
                              ★ {fl.star}/{fl.maxStar}
                            </span>
                          </div>
                          <div className="grid gap-2.5 md:grid-cols-3">
                            {fl.levels.map((lv) => (
                              <div
                                key={lv.index}
                                className="rounded-xl border border-white/10 bg-white/[0.025] p-3"
                              >
                                <div className="mb-2 flex items-center justify-between text-[11px]">
                                  <span className="font-semibold text-slate-200">
                                    Câmara {lv.index}
                                  </span>
                                  <span className="text-amber-300">
                                    {'★'.repeat(lv.star)}
                                    <span className="text-slate-600">
                                      {'★'.repeat(Math.max(0, lv.maxStar - lv.star))}
                                    </span>
                                  </span>
                                </div>
                                <div className="space-y-1.5">
                                  {lv.battles.map((b) => (
                                    <div key={b.index} className="flex flex-wrap gap-1.5">
                                      {b.avatars.map((a) => (
                                        <img
                                          key={a.id}
                                          src={a.icon}
                                          alt={`Nv.${a.level}`}
                                          title={`Nv. ${a.level}`}
                                          className={`h-9 w-9 rounded-lg border object-cover ${
                                            a.rarity === 5
                                              ? 'border-amber-300/50 bg-amber-950/35'
                                              : 'border-violet-300/45 bg-violet-950/35'
                                          }`}
                                        />
                                      ))}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                  )}
                </div>
              </>
            ) : (
              <p className="py-6 text-center text-xs text-slate-400">Carregando...</p>
            )}
          </div>
        </section>
      )}

      {/* ==================== TEATRO ==================== */}
      {activeTab === 'theater' && (
        <section className="nexus-celestial-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-rose-500/15 blur-3xl" />
          {toolErrors.theater && !theater ? (
            <p className="text-xs text-amber-200">{toolErrors.theater}</p>
          ) : theater && theater.hasData ? (
            <div className="relative space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-400/40 bg-slate-900 shadow-md">
                    <img
                      src="https://static.wikia.nocookie.net/gensin-impact/images/1/15/System_Imaginarium_Theater.png"
                      alt="Teatro Imaginário"
                      className="h-6 w-6 object-contain"
                    />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-white">
                      Teatro Imaginário
                    </h3>
                    <p className="text-xs text-slate-400">
                      {fmtDate(theater.startTime)} — {fmtDate(theater.endTime)}
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-rose-300/35 bg-rose-500/15 px-3.5 py-1 text-xs font-bold text-rose-200">
                  {THEATER_DIFF[theater.difficultyId] || `Dificuldade ${theater.difficultyId}`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="flex items-center gap-3 rounded-2xl border border-rose-300/20 bg-black/35 p-3.5 backdrop-blur-md">
                  <AnimatedRing
                    percent={Math.min(100, (theater.maxRoundId / 10) * 100)}
                    size={50}
                    strokeWidth={4.5}
                    color="#fb7185"
                  >
                    <span className="font-mono text-xs font-extrabold text-white">
                      {theater.maxRoundId}
                    </span>
                  </AnimatedRing>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Ato Máximo
                    </div>
                    <div className="font-display text-lg font-extrabold text-white">
                      Ato {theater.maxRoundId}
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Estrelas
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-amber-300">
                    {theater.getMedalRoundList.filter((v) => v === 1).length}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Elenco
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-display text-2xl font-extrabold text-white">
                    <Users className="h-4 w-4 text-sky-300" />
                    {theater.avatarCastNum}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Tempo
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-white">
                    {fmtDuration(theater.totalUseTime)}
                  </div>
                </div>
              </div>

              {theater.rounds.length > 0 && (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {theater.rounds.map((r, rIdx) => (
                    <div
                      key={`${r.roundId}-${rIdx}`}
                      className="rounded-2xl border border-white/10 bg-black/30 p-3.5 backdrop-blur-md"
                    >
                      <div className="mb-2.5 flex items-center justify-between text-xs">
                        <span className="font-display font-bold text-white">Ato {r.roundId}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            r.isGetMedal
                              ? 'border border-amber-300/30 bg-amber-400/15 text-amber-200'
                              : 'text-slate-400'
                          }`}
                        >
                          {r.isGetMedal ? '★ Estrela' : 'Concluído'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {r.avatars.map((a) => (
                          <img
                            key={`${r.roundId}-${rIdx}-${a.avatarId}`}
                            src={a.image}
                            alt={a.name}
                            title={`${a.name} · Nv. ${a.level}`}
                            className={`h-9 w-9 rounded-lg border object-cover ${
                              a.rarity === 5
                                ? 'border-amber-300/50 bg-amber-950/35'
                                : 'border-violet-300/45 bg-violet-950/35'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-400">
              {loading ? 'Carregando...' : 'Sem registros nesta temporada.'}
            </p>
          )}
        </section>
      )}

      {/* ==================== CONFRONTO (STYGIAN ONSLAUGHT) ==================== */}
      {activeTab === 'stygian' && (
        <section className="nexus-celestial-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-orange-500/15 blur-3xl" />
          {toolErrors.stygian && !stygian ? (
            <p className="text-xs text-amber-200">{toolErrors.stygian}</p>
          ) : stygian && stygian.hasData ? (
            <div className="relative space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-orange-400/40 bg-slate-900 shadow-md">
                    <img
                      src="https://static.wikia.nocookie.net/gensin-impact/images/4/41/Stygian_Onslaught.png"
                      alt="Confronto Estígio"
                      className="h-7 w-7 rounded-xl object-cover"
                    />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-white">
                      Confronto Estígio
                    </h3>
                    <p className="text-xs text-slate-400">
                      {stygian.scheduleName}
                      {stygian.startTime > 0
                        ? ` · ${fmtDate(stygian.startTime)} — ${fmtDate(stygian.endTime)}`
                        : ''}
                    </p>
                  </div>
                </div>
                {stygian.difficulty > 0 && (
                  <span className="rounded-full border border-orange-300/35 bg-orange-500/15 px-3.5 py-1 text-xs font-bold text-orange-200">
                    {STYGIAN_DIFF[stygian.difficulty] || `Dif. ${stygian.difficulty}`}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-orange-300/20 bg-black/35 p-3.5 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Dificuldade
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-white">
                    {stygian.difficulty > 0 ? `Nível ${stygian.difficulty}` : '—'}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Tempo Total
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-amber-300">
                    {fmtDuration(stygian.second)}
                  </div>
                </div>
                <div className="col-span-2 rounded-2xl border border-white/10 bg-black/35 p-3.5 backdrop-blur-md sm:col-span-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Chefes
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-white">
                    {stygian.single.length}
                  </div>
                </div>
              </div>

              {stygian.single.length > 0 && (
                <div className="grid gap-3 md:grid-cols-3">
                  {stygian.single.map((ch, idx) => (
                    <div
                      key={`${ch.name}-${idx}`}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-black/35 p-4 backdrop-blur-md"
                    >
                      <div className="flex items-start gap-3">
                        {ch.monsterIcon && (
                          <img
                            src={ch.monsterIcon}
                            alt={ch.monsterName || ch.name}
                            className="h-12 w-12 shrink-0 rounded-xl border border-orange-300/25 bg-black/40 object-cover"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-display text-sm font-bold text-white">
                            {ch.monsterName || ch.name}
                          </div>
                          <div className="text-[11px] text-orange-200/90">
                            {ch.second > 0 ? `Concluído em ${fmtDuration(ch.second)}` : 'Concluído'}
                            {ch.monsterLevel ? ` · Nv. ${ch.monsterLevel}` : ''}
                          </div>
                        </div>
                      </div>

                      {ch.teams.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
                          {ch.teams.map((a, aIdx) => (
                            <img
                              key={`${a.avatarId}-${aIdx}`}
                              src={a.image}
                              alt={a.name}
                              title={`${a.name} · Nv. ${a.level}`}
                              className={`h-9 w-9 rounded-lg border object-cover ${
                                a.rarity === 5
                                  ? 'border-amber-300/50 bg-amber-950/35'
                                  : 'border-violet-300/45 bg-violet-950/35'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-orange-300/25 bg-orange-500/10 text-orange-300">
                <Flame className="h-5 w-5" />
              </div>
              <h3 className="font-display text-base font-bold text-white">Confronto Estígio</h3>
              <p className="mt-1 text-xs text-slate-400">
                {loading
                  ? 'Carregando...'
                  : 'Sem registros concluídos nesta temporada.'}
              </p>
            </div>
          )}
        </section>
      )}

      {/* ==================== ATALHOS ==================== */}
      {activeTab === 'links' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {OFFICIAL_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              target="_blank"
              rel="noreferrer"
              className={`nexus-celestial-card group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-5 transition hover:-translate-y-0.5 ${item.accent}`}
            >
              <div
                className={`pointer-events-none absolute inset-0 bg-gradient-to-br opacity-80 ${item.glow}`}
              />
              <div className="relative">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-white">{item.title}</h3>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                </div>
                <p className="text-xs text-slate-300">{item.desc}</p>
              </div>
              <span className="relative mt-4 inline-flex items-center gap-1 text-[11px] font-semibold">
                <Sparkles className="h-3 w-3" />
                Abrir →
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
