'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Gift,
  RefreshCw,
  Shield,
  Sparkles,
  Wallet
} from 'lucide-react';
import { AnimatedRing } from '@/components/AnimatedRing';
import { supabase } from '@/lib/supabase';
import type {
  HoyolabCheckinData,
  HoyolabDetailedNote,
  HoyolabDiaryData
} from '@/lib/hoyolab-server';

interface HomeLiveStatusProps {
  onOpenJourney: () => void;
  onNoteLoaded?: (note: HoyolabDetailedNote) => void;
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return 'Pronta';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

const HOME_CACHE_KEY = 'teyvat_nexus_home_live_v1';

export function HomeLiveStatus({ onOpenJourney, onNoteLoaded }: HomeLiveStatusProps) {
  const [note, setNote] = useState<HoyolabDetailedNote | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(HOME_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { note?: HoyolabDetailedNote };
        return parsed.note || null;
      }
    } catch {
      // ignora
    }
    return null;
  });
  const [checkin, setCheckin] = useState<HoyolabCheckinData | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(HOME_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { checkin?: HoyolabCheckinData };
        return parsed.checkin || null;
      }
    } catch {
      // ignora
    }
    return null;
  });
  const [diary, setDiary] = useState<HoyolabDiaryData | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(HOME_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { diary?: HoyolabDiaryData };
        return parsed.diary || null;
      }
    } catch {
      // ignora
    }
    return null;
  });
  const [loading, setLoading] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimHint, setClaimHint] = useState<string | null>(null);

  useEffect(() => {
    if (note) {
      onNoteLoaded?.(note);
    }
  }, [note, onNoteLoaded]);

  const getToken = useCallback(async () => {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  }, []);

  const loadStatus = useCallback(async () => {
    const token = await getToken();
    if (!token) return;
    setLoading(true);
    try {
      const [noteRes, checkRes, diaryRes] = await Promise.all([
        fetch('/api/hoyolab-tools?tool=note', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store'
        }),
        fetch('/api/hoyolab-tools?tool=checkin', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store'
        }),
        fetch('/api/hoyolab-tools?tool=diary&month=0', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store'
        })
      ]);
      let nextNote = note;
      let nextCheckin = checkin;
      let nextDiary = diary;
      if (noteRes.ok) {
        const nj = await noteRes.json();
        if (nj.note) {
          nextNote = nj.note;
          setNote(nj.note);
          onNoteLoaded?.(nj.note);
        }
      }
      if (checkRes.ok) {
        const cj = await checkRes.json();
        if (cj.checkin) {
          nextCheckin = cj.checkin;
          setCheckin(cj.checkin);
        }
      }
      if (diaryRes.ok) {
        const dj = await diaryRes.json();
        if (dj.diary) {
          nextDiary = dj.diary;
          setDiary(dj.diary);
        }
      }
      try {
        localStorage.setItem(
          HOME_CACHE_KEY,
          JSON.stringify({ note: nextNote, checkin: nextCheckin, diary: nextDiary })
        );
      } catch {
        // ignora
      }
    } catch {
      // falha silenciosa na Home
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getToken, onNoteLoaded]);

  useEffect(() => {
    void loadStatus();
    if (!supabase) return;
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        void loadStatus();
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [loadStatus]);

  const handleQuickCheckin = async () => {
    const token = await getToken();
    if (!token) return;
    setClaiming(true);
    setClaimHint(null);
    try {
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
      if (json.claimed) setClaimHint('Resgatado!');
      else if (json.alreadySigned) setClaimHint('Já feito hoje!');
      else setClaimHint(json.message || 'Abrir Jornada.');
      window.setTimeout(() => setClaimHint(null), 3500);
    } finally {
      setClaiming(false);
    }
  };

  if (!note) {
    if (!loading) return null;
    return (
      <section className="nexus-celestial-card animate-pulse rounded-2xl p-4 sm:p-5">
        <div className="mb-3 h-5 w-36 rounded-full bg-white/10" />
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-20 rounded-2xl bg-white/[0.05]" />
          <div className="h-20 rounded-2xl bg-white/[0.05]" />
          <div className="h-20 rounded-2xl bg-white/[0.05]" />
          <div className="h-20 rounded-2xl bg-white/[0.05]" />
        </div>
      </section>
    );
  }

  const coinPct = Math.min(
    100,
    Math.round((note.currentHomeCoin / Math.max(1, note.maxHomeCoin)) * 100)
  );
  const taskPct = Math.min(
    100,
    Math.round((note.finishedTaskNum / Math.max(1, note.totalTaskNum)) * 100)
  );
  const bossesUsed = Math.max(0, note.resinDiscountNumLimit - note.remainResinDiscountNum);
  const bossPct = Math.min(
    100,
    Math.round((bossesUsed / Math.max(1, note.resinDiscountNumLimit)) * 100)
  );
  const finishedExp = note.expeditions.filter(
    (e) => e.status === 'Finished' || e.remainedTime <= 0
  ).length;
  const checkinPct = checkin
    ? Math.min(100, Math.round((checkin.totalSignDay / Math.max(1, checkin.awards.length)) * 100))
    : 0;

  return (
    <section className="nexus-celestial-card relative overflow-hidden rounded-2xl p-4 sm:p-5">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-amber-400/10 blur-3xl" />

      <div className="relative mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-amber-300/30 bg-amber-400/10 text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <h3 className="font-display text-sm font-bold text-white sm:text-base">
            Resumo do Dia
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            title="Atualizar"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-slate-300 transition hover:border-amber-300/50 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenJourney}
            className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-amber-300/50 hover:text-white"
          >
            Jornada →
          </button>
        </div>
      </div>

      {/* Linha 1: 4 cards (Bule, Comissões Diárias, Chefes Semanais, Check-in Mensal) */}
      <div className="relative grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {/* Bule de Relachá */}
        <div className="nexus-glass flex items-center gap-3 rounded-2xl px-3.5 py-3">
          <AnimatedRing percent={coinPct} size={46} strokeWidth={4} color="#f59e0b">
            <img
              src="https://enka.network/ui/UI_ItemIcon_204.png"
              alt="Bule"
              className="h-5 w-5 object-contain"
            />
          </AnimatedRing>
          <div className="min-w-0">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Bule de Relachá
            </div>
            <div className="font-mono text-sm font-extrabold text-white">
              {note.currentHomeCoin.toLocaleString('pt-BR')}
              <span className="text-[10px] font-normal text-slate-400">
                /{note.maxHomeCoin.toLocaleString('pt-BR')}
              </span>
            </div>
            <div className="text-[10px] text-amber-200/80">
              {note.currentHomeCoin >= note.maxHomeCoin
                ? 'Cheio agora'
                : `Cheio em ${formatDuration(note.homeCoinRecoverySeconds)}`}
            </div>
          </div>
        </div>

        {/* Comissões Diárias */}
        <div className="nexus-glass flex items-center gap-3 rounded-2xl px-3.5 py-3">
          <AnimatedRing percent={taskPct} size={46} strokeWidth={4} color="#34d399">
            <span className="font-mono text-[11px] font-extrabold text-white">
              {note.finishedTaskNum}/{note.totalTaskNum}
            </span>
          </AnimatedRing>
          <div className="min-w-0">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Comissões Diárias
            </div>
            <div className="font-mono text-sm font-extrabold text-white">
              {note.finishedTaskNum} de {note.totalTaskNum}
            </div>
            {typeof note.attendancePoints === 'number' && (
              <div className="text-[10px] text-emerald-300/85">
                {note.attendancePoints} pts salvos
              </div>
            )}
          </div>
        </div>

        {/* Chefes Semanais */}
        <div className="nexus-glass flex items-center gap-3 rounded-2xl px-3.5 py-3">
          <AnimatedRing percent={bossPct} size={46} strokeWidth={4} color="#a78bfa">
            <Shield className="h-4 w-4 text-violet-300" />
          </AnimatedRing>
          <div className="min-w-0">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Chefes Semanais
            </div>
            <div className="font-mono text-sm font-extrabold text-white">
              {bossesUsed}/{note.resinDiscountNumLimit}{' '}
              <span className="text-[10px] font-normal text-slate-400">feitos</span>
            </div>
            <div className="text-[10px] text-violet-200/80">
              {note.remainResinDiscountNum > 0
                ? `${note.remainResinDiscountNum} desconto(s) livre(s)`
                : 'Todos usados'}
            </div>
          </div>
        </div>

        {/* Check-in Mensal */}
        <button
          type="button"
          onClick={() => void handleQuickCheckin()}
          disabled={claiming || Boolean(checkin?.isSign)}
          className="nexus-glass flex items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition hover:border-amber-300/40 disabled:cursor-default"
        >
          <AnimatedRing
            percent={checkinPct}
            size={46}
            strokeWidth={4}
            color={checkin?.isSign ? '#34d399' : '#fbbf24'}
          >
            <Gift className={`h-4 w-4 ${checkin?.isSign ? 'text-emerald-300' : 'text-amber-300'}`} />
          </AnimatedRing>
          <div className="min-w-0">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Check-in Mensal
            </div>
            <div className="font-mono text-sm font-extrabold text-white">
              {checkin ? `${checkin.totalSignDay}/${checkin.awards.length || 31}` : '—'}{' '}
              <span className="text-[10px] font-normal text-slate-400">dias</span>
            </div>
            <div className={`text-[10px] ${checkin?.isSign ? 'text-emerald-300' : 'text-amber-200'}`}>
              {checkin?.isSign ? 'Resgatado hoje' : claiming ? 'Resgatando...' : 'Toque p/ resgatar'}
            </div>
          </div>
        </button>
      </div>

      {/* Linha 2: Ganhos do Mês (Gemas + Mora lado a lado) & Expedições em círculos limpos */}
      <div className="relative mt-2.5 grid gap-2.5 lg:grid-cols-12">
        {/* Ganhos do Mês */}
        <button
          type="button"
          onClick={onOpenJourney}
          className="nexus-glass flex flex-col justify-center gap-2 rounded-2xl px-4 py-3 text-left transition hover:border-sky-300/40 lg:col-span-5"
        >
          <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Wallet className="h-3 w-3 text-sky-300" />
              Ganhos do Mês
            </span>
            <span className="text-sky-300">Ver Diário →</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <img
                src="https://enka.network/ui/UI_ItemIcon_201.png"
                alt="Gemas Essenciais"
                className="h-6 w-6 shrink-0 object-contain"
              />
              <div>
                <div className="font-mono text-sm font-extrabold text-white">
                  {diary ? diary.currentPrimogems.toLocaleString('pt-BR') : '—'}
                </div>
                <div className="text-[9px] text-sky-300">Gemas</div>
              </div>
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div className="flex items-center gap-2">
              <img
                src="https://enka.network/ui/UI_ItemIcon_202.png"
                alt="Mora"
                className="h-6 w-6 shrink-0 object-contain"
              />
              <div>
                <div className="font-mono text-sm font-extrabold text-white">
                  {diary ? diary.currentMora.toLocaleString('pt-BR') : '—'}
                </div>
                <div className="text-[9px] text-amber-300">Mora</div>
              </div>
            </div>
          </div>
        </button>

        {/* Expedições em círculos limpos sem mini-box */}
        <div className="nexus-glass flex flex-col justify-center gap-2 rounded-2xl px-4 py-3 lg:col-span-7">
          <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Compass className="h-3 w-3 text-emerald-300" />
              Expedições ({note.expeditions.length}/{note.maxExpeditionNum})
            </span>
            <span className={finishedExp > 0 ? 'text-emerald-300' : 'text-slate-400'}>
              {finishedExp === note.expeditions.length && note.expeditions.length > 0
                ? 'Todas prontas!'
                : finishedExp > 0
                  ? `${finishedExp} pronta(s)`
                  : 'Em andamento'}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-start gap-4 sm:gap-5">
            {note.expeditions.map((exp, idx) => {
              const done = exp.status === 'Finished' || exp.remainedTime <= 0;
              const expPct = done
                ? 100
                : Math.max(10, Math.round(((72000 - Math.min(72000, exp.remainedTime)) / 72000) * 100));
              return (
                <div
                  key={`${exp.avatarSideIcon}-${idx}`}
                  className="flex flex-col items-center gap-1"
                  title={done ? 'Pronta para coletar' : formatDuration(exp.remainedTime)}
                >
                  <div className="relative">
                    <AnimatedRing
                      percent={expPct}
                      size={44}
                      strokeWidth={3.2}
                      color={done ? '#34d399' : '#38bdf8'}
                    >
                      {exp.avatarSideIcon ? (
                        <img
                          src={exp.avatarSideIcon}
                          alt=""
                          className="h-8 w-8 rounded-full bg-black/40 object-cover"
                        />
                      ) : null}
                    </AnimatedRing>
                    {done && (
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 text-[#060608] shadow">
                        <CheckCircle2 className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono text-[9px] font-bold ${
                      done ? 'text-emerald-300' : 'text-slate-300'
                    }`}
                  >
                    {done ? 'Pronta' : formatDuration(exp.remainedTime)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
