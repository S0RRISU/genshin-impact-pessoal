'use client';

import { useState } from 'react';
import { ArrowLeft, Award, Calculator, CheckCircle2, Flame, Sparkles, Trophy } from 'lucide-react';
import { BuildCardStudio } from '@/components/BuildCardStudio';
import { BuildTierSeal } from '@/components/BuildTierSeal';
import { ElementIcon } from '@/components/ElementIcon';
import { ELEMENT_THEME } from '@/lib/assets';
import {
  evaluateBuild,
  getCvTier,
  type RankingCategory
} from '@/lib/cv';
import type { CharacterBuild } from '@/types/nexus';

interface RankingsViewProps {
  characters: CharacterBuild[];
}

type SortMode = 'ideal' | 'rv' | 'cv';

const ROLE_FILTERS: Array<{ key: RankingCategory; label: string }> = [
  { key: 'all', label: 'Todos' },
  { key: 'dps', label: 'Main DPS' },
  { key: 'subdps', label: 'Sub-DPS' },
  { key: 'reaction', label: 'Reação / Prof.' },
  { key: 'support', label: 'Suporte / Buffer' }
];

export function RankingsView({ characters }: RankingsViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<RankingCategory>('all');
  const [sortMode, setSortMode] = useState<SortMode>('ideal');

  // Simulador de artefato
  const [cr, setCr] = useState(10.5);
  const [cd, setCd] = useState(21.0);
  const [usefulBonus, setUsefulBonus] = useState(11.7);

  const ranked = characters
    .filter((c) => c.artifacts.length > 0 || c.stats !== null)
    .map((ch) => ({ ch, evalData: evaluateBuild(ch) }))
    .filter(({ evalData }) =>
      roleFilter === 'all' ? true : evalData.idealBuild.category === roleFilter
    )
    .sort((a, b) => {
      if (sortMode === 'rv') return b.evalData.totalRv - a.evalData.totalRv;
      if (sortMode === 'cv') return b.evalData.totalCv - a.evalData.totalCv;
      return b.evalData.idealScore - a.evalData.idealScore;
    });

  const selectedIdx = ranked.findIndex((r) => r.ch.id === selectedId);
  const selectedEntry = selectedIdx >= 0 ? ranked[selectedIdx] : null;

  const calcCv = Number((cr * 2 + cd).toFixed(1));
  const calcRv = Math.round(((cr / 3.89) + (cd / 7.77) + (usefulBonus / 5.83)) * 100);
  const calcTier = getCvTier(calcCv);

  const getKeyStatLine = (ch: CharacterBuild, scaling: string) => {
    if (!ch.stats) return ch.element;
    if (scaling === 'def') return `DEF ${ch.stats.def.toLocaleString('pt-BR')} · ${ch.stats.critRate}/${ch.stats.critDmg}`;
    if (scaling === 'hp') return `Vida ${ch.stats.hp.toLocaleString('pt-BR')} · Recarga ${ch.stats.er}%`;
    if (scaling === 'em') return `Prof. ${ch.stats.em} · Recarga ${ch.stats.er}%`;
    if (scaling === 'er') return `Recarga ${ch.stats.er}% · Vida ${ch.stats.hp.toLocaleString('pt-BR')}`;
    return `ATQ ${ch.stats.atk.toLocaleString('pt-BR')} · ${ch.stats.critRate}/${ch.stats.critDmg}`;
  };

  // Tela 1: Ranking Pessoal da Sua Conta (avaliado pela Build Ideal real de cada personagem!)
  if (!selectedEntry) {
    const eliteCount = ranked.filter((r) => r.evalData.idealScore >= 84).length;
    const readyCount = ranked.filter(
      (r) => r.evalData.idealScore >= 62 && r.evalData.idealScore < 84
    ).length;

    return (
      <div className="space-y-5">
        <section className="nexus-celestial-card rounded-2xl p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
                <Trophy className="h-5 w-5 text-amber-300" />
                Builds Ideais da Sua Conta
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Classificação pessoal dos seus personagens segundo a <strong>build ideal real</strong> de cada um (sem disputar com outros jogadores).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-amber-300/40 bg-amber-400/10 px-3 py-1 text-[11px] font-bold text-amber-200">
                {eliteCount} Ideais / Meta (SS/S)
              </span>
              <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                {readyCount} Bem Buildados (A/A+)
              </span>
            </div>
          </div>

          {/* Filtros reais por função + critério de ordenação */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 border-y border-white/10 py-3">
            <div className="flex flex-wrap gap-1.5">
              {ROLE_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setRoleFilter(f.key)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    roleFilter === f.key
                      ? 'border-amber-300 bg-amber-400/15 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400">Ordenar:</span>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="rounded-xl border border-white/15 bg-black/45 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <option value="ideal">Build Ideal (%)</option>
                <option value="rv">Roll Value Útil (RV%)</option>
                <option value="cv">Pontuação Crítica (CV)</option>
              </select>
            </div>
          </div>

          {ranked.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-black/25 p-8 text-center text-xs text-slate-400">
              Nenhum personagem encontrado nesse filtro.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ranked.map(({ ch, evalData }, idx) => {
                const el = ELEMENT_THEME[ch.element];
                const metricBadge =
                  sortMode === 'rv'
                    ? `${evalData.totalRv}% RV`
                    : sortMode === 'cv'
                      ? `${evalData.totalCv} CV`
                      : `${evalData.idealScore}% Ideal`;

                const isSS = evalData.tier === 'SS' || evalData.tier === 'S+';
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedId(ch.id)}
                    className={`group flex items-center gap-3 rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 ${
                      isSS
                        ? 'nx-rank-ss-card bg-gradient-to-br from-amber-950/50 via-black/55 to-amber-950/35'
                        : 'border-white/12 bg-black/35 hover:border-amber-300/60'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <img
                        src={ch.avatarUrl}
                        alt={ch.name}
                        className="h-12 w-12 rounded-full border-2 object-cover"
                        style={{ borderColor: isSS ? '#fbbf24' : el.color }}
                      />
                      <span className="nx-keep-dark-text absolute -left-1.5 -top-1.5 rounded-md bg-slate-950/90 px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-amber-200">
                        #{idx + 1}
                      </span>
                      <span className="absolute -bottom-1 -right-1 rounded-full bg-slate-950/90 p-0.5">
                        <ElementIcon element={ch.element} className="h-3.5 w-3.5" color={el.color} />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate font-display text-sm font-bold text-white">
                          {ch.name}
                        </span>
                        <BuildTierSeal
                          tier={evalData.tier}
                          size="sm"
                          showIdealLabel={isSS || evalData.tier === 'S'}
                        />
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] text-slate-300">
                        <span className="truncate">
                          {getKeyStatLine(ch, evalData.idealBuild.scalingStat)}
                        </span>
                        <span
                          className="nx-tier-metric shrink-0 font-mono text-[11px] font-extrabold"
                          style={{ color: evalData.tierColor }}
                        >
                          {metricBadge}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${evalData.idealScore}%`,
                              backgroundColor: evalData.tierColor
                            }}
                          />
                        </div>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {evalData.qualityLabel}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  const character = selectedEntry.ch;
  const evaluation = selectedEntry.evalData;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:border-amber-300/50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para Suas Builds
        </button>

        <span className="rounded-xl border border-amber-300/40 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200">
          #{selectedIdx + 1} de {ranked.length} na sua conta · {evaluation.idealBuild.primaryStatLabel}
        </span>
      </div>

      {/* Card Panorâmico Estilo Enka.Network (3 colunas) + Radar Calibrado */}
      <BuildCardStudio
        character={character}
        evaluation={evaluation}
        variant="enka"
        rankBadge={{
          position: selectedIdx + 1,
          total: ranked.length,
          focusLabel: `Tier ${evaluation.tier} · ${evaluation.idealScore}% Ideal`
        }}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="nexus-celestial-card rounded-2xl p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-3">
            <img
              src={character.avatarUrl}
              alt={character.name}
              className="h-11 w-11 rounded-full border-2 border-amber-300/60 object-cover"
            />
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Award className="h-5 w-5 text-amber-300" />
                Diagnóstico de Artefatos — {character.name}
              </h2>
              <p className="text-xs text-slate-400">
                Roll Value Útil (RV%) considera apenas os atributos que realmente fortalecem {character.name} ({evaluation.idealBuild.primaryStatLabel}).
              </p>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <span className="text-[11px] text-slate-400">Índice Build Ideal</span>
              <div
                className="mt-1 font-mono text-xl font-extrabold"
                style={{ color: evaluation.tierColor }}
              >
                {evaluation.idealScore}% ({evaluation.tier})
              </div>
              <span className="text-[11px] text-slate-400">{evaluation.qualityLabel}</span>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <span className="text-[11px] text-slate-400">Roll Value Útil</span>
              <div className="mt-1 font-mono text-xl font-bold text-sky-300">
                {evaluation.totalRv}%
              </div>
              <span className="text-[11px] text-slate-400">
                Média {evaluation.avgRv}% / peça
              </span>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <span className="text-[11px] text-slate-400">Crit Value (Ref.)</span>
              <div className="mt-1 font-mono text-xl font-bold text-white">
                {evaluation.totalCv} CV
              </div>
              <span className="text-[11px] text-emerald-300">
                Média {evaluation.avgCv} / peça
              </span>
            </div>
          </div>

          {/* Diagnóstico objetivo em português */}
          {evaluation.diagnostics.length > 0 && (
            <div className="mb-4 space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                <Sparkles className="h-3.5 w-3.5" />
                Resumo da Build Ideal
              </div>
              {evaluation.diagnostics.map((d, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-1.5 ${
                    d.startsWith('✓') ? 'text-emerald-300' : 'text-slate-200'
                  }`}
                >
                  {d.startsWith('✓') && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                  <span>{d.replace(/^✓\s*/, '')}</span>
                </div>
              ))}
            </div>
          )}

          {evaluation.weakestPiece && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <Flame className="h-4 w-4 shrink-0" />
              <span>
                Peça prioritária para melhorar:{' '}
                <strong>{evaluation.weakestPiece.piece.slot}</strong> (
                {evaluation.weakestPiece.rv}% RV útil · {evaluation.weakestPiece.cv} CV).
              </span>
            </div>
          )}

          <div className="space-y-2.5">
            {evaluation.pieceEvals.map(({ piece, cv, rv, tier }) => {
              const width = Math.min(100, Math.round((rv / 580) * 100));
              return (
                <div
                  key={piece.slot}
                  className="rounded-xl border border-white/10 bg-black/25 p-3"
                >
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      {piece.slot}{' '}
                      <span className="font-normal text-slate-400">· {piece.set}</span>
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${tier.bgClass}`}
                    >
                      {rv}% RV · {cv.toFixed(1)} CV · {tier.label}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${width}%`, backgroundColor: tier.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="nexus-glass rounded-2xl p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
              <Calculator className="h-4 w-4 text-sky-400" />
              Simulador de Artefato
            </h3>
            <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] text-sky-200">
              CV &amp; RV%
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block text-slate-400">Taxa Crítica (%)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={cr}
                onChange={(e) => setCr(Number(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">Dano Crítico (%)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={cd}
                onChange={(e) => setCd(Number(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">
                Substatus útil extra (DEF% / Vida% / ATQ% / ER%)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={usefulBonus}
                onChange={(e) => setUsefulBonus(Number(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-white/10 bg-black/35 p-5 text-center">
            <div className="font-mono text-4xl font-bold" style={{ color: calcTier.color }}>
              {calcRv}% RV
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-300">
              {calcCv.toFixed(1)} CV
            </div>
            <div className="mt-2">
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${calcTier.bgClass}`}
              >
                Qualidade: {calcTier.label}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
