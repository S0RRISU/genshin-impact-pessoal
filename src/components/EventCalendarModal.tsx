'use client';

import { useMemo, useState } from 'react';
import { Calendar, Clock, ExternalLink, Sparkles, X } from 'lucide-react';

export interface CalendarEventItem {
  id: number;
  name: string;
  description?: string;
  imageUrl?: string;
  link?: string;
  startTime: number;
  endTime: number;
  status: 'active' | 'upcoming' | 'ended';
  kind: 'event' | 'banner' | 'reset';
}

interface EventCalendarModalProps {
  open: boolean;
  version?: string;
  events: CalendarEventItem[];
  initialEventId?: number | null;
  onClose: () => void;
}

function formatDateBr(epochSec: number): string {
  if (!epochSec) return '—';
  return new Date(epochSec * 1000).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatCountdown(ev: CalendarEventItem, nowSec: number): string {
  if (ev.status === 'ended') {
    return ev.endTime > 0 ? `Encerrado em ${formatDateBr(ev.endTime)}` : 'Encerrado';
  }
  if (ev.status === 'upcoming' && ev.startTime > nowSec) {
    const diff = ev.startTime - nowSec;
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    return d > 0 ? `Começa em ${d}d ${h}h` : `Começa em ${h}h`;
  }
  if (ev.endTime > nowSec) {
    const diff = ev.endTime - nowSec;
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    return d > 0 ? `Termina em ${d}d ${h}h` : `Termina em ${h}h`;
  }
  return 'Ativo nesta versão';
}

function calcTimeProgress(ev: CalendarEventItem, nowSec: number): number {
  if (ev.status === 'ended') return 100;
  if (ev.status === 'upcoming') return 0;
  if (ev.startTime > 0 && ev.endTime > ev.startTime) {
    return Math.max(4, Math.min(100, Math.round(((nowSec - ev.startTime) / (ev.endTime - ev.startTime)) * 100)));
  }
  return 50;
}

export function EventCalendarModal({
  open,
  version,
  events,
  initialEventId,
  onClose
}: EventCalendarModalProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'upcoming' | 'ended'>('active');
  const [selectedId, setSelectedId] = useState<number | null>(initialEventId ?? null);

  const nowSec = Math.floor(Date.now() / 1000);

  const counts = useMemo(
    () => ({
      all: events.length,
      active: events.filter((e) => e.status === 'active').length,
      upcoming: events.filter((e) => e.status === 'upcoming').length,
      ended: events.filter((e) => e.status === 'ended').length
    }),
    [events]
  );

  const filtered = useMemo(() => {
    const list = filter === 'all' ? events : events.filter((e) => e.status === filter);
    return [...list].sort((a, b) => {
      if (a.endTime && b.endTime) return a.endTime - b.endTime;
      if (a.endTime) return -1;
      if (b.endTime) return 1;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
  }, [events, filter]);

  const selectedEvent =
    events.find((e) => e.id === (selectedId ?? initialEventId)) || filtered[0] || null;

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nexus-celestial-card flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl shadow-2xl"
      >
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4 sm:p-5">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-extrabold text-white sm:text-lg">
              <Calendar className="h-5 w-5 text-amber-300" />
              Calendário de Eventos &amp; Resets {version ? `· v${version}` : ''}
            </h2>
            <p className="text-xs text-slate-400">
              Acompanhe início, término, barra de tempo e resets mensais (Abismo, Teatro e Loja).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar calendário"
            className="rounded-xl border border-white/15 bg-black/30 p-2 text-slate-300 transition hover:border-amber-300/60 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Abas de Status */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 bg-black/20 px-4 py-2.5 sm:px-5">
          {(
            [
              ['active', `Em Andamento (${counts.active})`],
              ['upcoming', `Em Breve (${counts.upcoming})`],
              ['ended', `Encerrados (${counts.ended})`],
              ['all', `Todos (${counts.all})`]
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                filter === k
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'border border-white/10 bg-black/25 text-slate-300 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Corpo: Lista com Linha do Tempo + Detalhe do Evento Clicado */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:p-5 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-7">
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-black/20 p-6 text-center text-xs text-slate-400">
                Nenhum evento nesta categoria no momento.
              </div>
            ) : (
              filtered.map((ev) => {
                const isSel = selectedEvent?.id === ev.id;
                const pct = calcTimeProgress(ev, nowSec);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedId(ev.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSel
                        ? 'border-amber-300 bg-amber-400/10'
                        : 'border-white/10 bg-black/25 hover:border-amber-300/45'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {ev.imageUrl ? (
                        <img
                          src={ev.imageUrl}
                          alt={ev.name}
                          className="h-12 w-16 shrink-0 rounded-lg bg-black/40 object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500/25 to-sky-500/20 text-amber-300">
                          <Sparkles className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-white">{ev.name}</span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${
                              ev.kind === 'banner'
                                ? 'bg-amber-400/20 text-amber-200'
                                : ev.kind === 'reset'
                                  ? 'bg-sky-500/20 text-sky-200'
                                  : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {ev.kind === 'banner' ? 'Banner' : ev.kind === 'reset' ? 'Reset' : 'Evento'}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                          <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                            <Clock className="h-3 w-3" />
                            {formatCountdown(ev, nowSec)}
                          </span>
                          {ev.endTime > 0 && <span>Até {formatDateBr(ev.endTime)}</span>}
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full ${
                              ev.status === 'ended'
                                ? 'bg-slate-500'
                                : ev.kind === 'banner'
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Painel de Detalhes do Evento Selecionado */}
          <div className="lg:col-span-5">
            {selectedEvent ? (
              <div className="sticky top-0 space-y-3 rounded-2xl border border-white/15 bg-black/30 p-4">
                {selectedEvent.imageUrl && (
                  <img
                    src={selectedEvent.imageUrl}
                    alt={selectedEvent.name}
                    className="h-36 w-full rounded-xl bg-black/40 object-contain"
                  />
                )}
                <div>
                  <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                    {formatCountdown(selectedEvent, nowSec)}
                  </span>
                  <h3 className="mt-2 font-display text-base font-extrabold text-white">
                    {selectedEvent.name}
                  </h3>
                  {selectedEvent.description && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      {selectedEvent.description}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/25 p-3 text-[11px]">
                  <div>
                    <div className="text-slate-400">Início</div>
                    <div className="font-semibold text-white">
                      {formatDateBr(selectedEvent.startTime)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Término</div>
                    <div className="font-semibold text-white">
                      {formatDateBr(selectedEvent.endTime)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={
                      selectedEvent.link ||
                      `https://genshin-impact.fandom.com/wiki/Special:Search?query=${encodeURIComponent(selectedEvent.name)}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
                  >
                    Ver Guia na Wiki
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-black/25 p-5 text-center text-xs text-slate-400">
                Clique em qualquer evento ao lado para ver as datas completas e o guia.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
