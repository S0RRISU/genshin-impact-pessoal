'use client';

import { useState } from 'react';
import {
  CalendarCheck2,
  ChevronDown,
  ChevronUp,
  Compass,
  Crown,
  Flame,
  KeyRound,
  MapPin,
  Shield,
  Sparkles,
  Swords,
  Theater,
  Trophy,
  Wallet
} from 'lucide-react';
import { AnimatedRing } from '@/components/AnimatedRing';
import { ElementIcon } from '@/components/ElementIcon';
import { HoyolabToolsView, type ToolSubTab } from '@/components/HoyolabToolsView';
import {
  ELEMENT_THEME,
  getOfficialNationInsignia,
  getRegionAtmosphere,
  getRegionBackgroundImage
} from '@/lib/assets';
import type { CharacterBuild, ElementType, PlayerProfile, RegionExploration } from '@/types/nexus';

const MAIN_NATIONS: Array<{ match: RegExp; element: ElementType }> = [
  { match: /^mondstadt$/i, element: 'Anemo' },
  { match: /^liyue$/i, element: 'Geo' },
  { match: /^inazuma$/i, element: 'Electro' },
  { match: /^sumeru$/i, element: 'Dendro' },
  { match: /^fontaine$/i, element: 'Hydro' },
  { match: /^natlan$/i, element: 'Pyro' },
  { match: /nod[\s-]?krai/i, element: 'Cryo' },
  { match: /snezhnaya/i, element: 'Cryo' }
];

function getRegionFallbackElement(name: string): ElementType | null {
  const clean = name.trim();
  const rule = MAIN_NATIONS.find((n) => n.match.test(clean));
  if (rule) return rule.element;
  if (/espinha|dragão|dragonspine/i.test(clean)) return 'Cryo';
  if (/enkanomiya|mar antigo|sea of bygone/i.test(clean)) return 'Hydro';
  if (/montanha sagrada|natlan/i.test(clean)) return 'Pyro';
  if (/chenyu|despenhadeiro|abismo|chasm/i.test(clean)) return 'Geo';
  if (/templo|pico|repouso/i.test(clean)) return 'Anemo';
  return null;
}

interface ExplorationViewProps {
  profile: PlayerProfile | null;
  activeChar: CharacterBuild | null;
  onOpenSyncModal: (mode?: 'uid' | 'cookies' | 'json') => void;
}

export function ExplorationView({
  profile,
  activeChar,
  onOpenSyncModal
}: ExplorationViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});
  const [activeSub, setActiveSub] = useState<'regions' | ToolSubTab>('regions');
  const regionAtm = getRegionAtmosphere(activeChar?.region);
  const explorations = profile?.explorations || [];

  // Agrupa sub-regiões filhas (ex.: Vale Chenyu -> Monte Laixin, Vale de Cima, Montanha ao Sul)
  const childrenByParent = new Map<string, RegionExploration[]>();
  for (const reg of explorations) {
    if (reg.parentId && reg.parentId > 0) {
      const key = String(reg.parentId);
      childrenByParent.set(key, [...(childrenByParent.get(key) || []), reg]);
    }
  }

  const allTopRegions = explorations.filter((r) => !r.parentId || r.parentId === 0);
  // Ordena primeiro as 8 Nações Principais em ordem canônica, depois as Regiões Especiais
  const mainNationRegions = MAIN_NATIONS.map((n) =>
    allTopRegions.find((r) => n.match.test(r.name.trim()))
  ).filter((r): r is RegionExploration => Boolean(r));
  const mainNationIds = new Set(mainNationRegions.map((r) => r.id));
  const specialRegions = allTopRegions.filter((r) => !mainNationIds.has(r.id));
  const topRegions = [...mainNationRegions, ...specialRegions];

  const journeyTabs: Array<{ key: 'regions' | ToolSubTab; label: string; icon: typeof Compass }> = [
    { key: 'regions', label: 'Regiões', icon: MapPin },
    { key: 'diary', label: 'Diário', icon: Wallet },
    { key: 'checkin', label: 'Check-in', icon: CalendarCheck2 },
    { key: 'abyss', label: 'Abismo', icon: Swords },
    { key: 'theater', label: 'Teatro', icon: Theater },
    { key: 'stygian', label: 'Confronto', icon: Flame },
    { key: 'links', label: 'Atalhos', icon: Compass }
  ];

  return (
    <div className="space-y-5">
      {/* Cabeçalho Cinematográfico Unificado: Jornada */}
      <section className="nexus-celestial-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-[55%] opacity-25"
          style={{
            backgroundImage: `url(${getRegionBackgroundImage(activeChar?.region)})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 50%, #000 100%)',
            maskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 50%, #000 100%)'
          }}
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300">
              <MapPin className="h-3 w-3" />
              <span>{regionAtm.name}</span>
            </div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Jornada
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Regiões, diário, check-in e desafios.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenSyncModal('cookies')}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:-translate-y-0.5 hover:border-amber-300/50"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-300" />
            Atualizar
          </button>
        </div>

        <div className="relative z-10 mt-5 flex w-fit max-w-full flex-wrap items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] p-1 backdrop-blur-md">
          {journeyTabs.map((t) => {
            const Icon = t.icon;
            const active = activeSub === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveSub(t.key)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#F3EFE7] text-[#060608] shadow-sm'
                    : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      {activeSub !== 'regions' ? (
        <HoyolabToolsView
          uid={profile?.uid}
          activeTab={activeSub}
          onOpenSyncModal={onOpenSyncModal}
        />
      ) : (
        <>
      <section className="nexus-celestial-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Exploração de Teyvat
            </h3>
            <p className="text-xs text-slate-400">
              Toque em uma região para ver sub-áreas, estátuas e chefes.
            </p>
          </div>
          <a
            href="https://act.hoyolab.com/ys/app/interactive-map/index.html?lang=pt-pt"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
          >
            <Compass className="h-3.5 w-3.5" />
            Mapa Interativo
          </a>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Conquistas</span>
              <img
                src="https://enka.network/ui/UI_AchievementIcon_O001.png"
                alt="Conquistas"
                className="h-5 w-5 object-contain"
              />
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-white">
              {profile ? profile.achievements.toLocaleString('pt-BR') : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Abismo Espiral</span>
              <img
                src="https://static.wikia.nocookie.net/gensin-impact/images/1/1c/Icon_Abyssal_Star.png"
                alt="Abismo Espiral"
                className="h-5 w-5 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
              />
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-white">
              {profile ? profile.abyss : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Teatro Imaginário</span>
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-slate-900/80 p-0.5">
                <img
                  src="https://static.wikia.nocookie.net/gensin-impact/images/1/15/System_Imaginarium_Theater.png"
                  alt="Teatro Imaginário"
                  className="h-4 w-4 object-contain"
                />
              </span>
            </div>
            <div className="mt-1 font-display text-xl font-bold text-white">
              {profile?.theater || '—'}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Confronto Abissal</span>
              <Swords className="h-4 w-4 text-orange-400" />
            </div>
            <div className="mt-1 font-display text-xl font-bold text-white">
              {profile?.stygian || '—'}
            </div>
          </div>
          <div className="col-span-2 rounded-xl border border-white/10 bg-black/30 p-3.5 sm:col-span-1">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Regiões</span>
              <Compass className="h-4 w-4 text-sky-400" />
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-white">
              {topRegions.length}
            </div>
          </div>
        </div>
      </section>

      <section className="nexus-celestial-card rounded-2xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-white">
            Progresso Regional ({mainNationRegions.length} nações principais · {specialRegions.length} regiões especiais)
          </h3>
          <span className="text-[11px] text-slate-400">
            Clique em um card para expandir os detalhes completos
          </span>
        </div>

        {topRegions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-black/25 p-8 text-center">
            <p className="text-sm text-slate-300">
              Percentuais de exploração ainda não carregados.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Entre com seu e-mail na aba Conta ou conecte seus Cookies de sessão para exibir os valores reais de todas as regiões da sua conta.
            </p>
            <button
              type="button"
              onClick={() => onOpenSyncModal('cookies')}
              className="mt-4 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
            >
              Conectar Cookies agora
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {topRegions.map((reg) => {
              const isExpanded = expandedId === reg.id;
              const childRegions = childrenByParent.get(reg.id) || [];
              const displayPct =
                reg.percentage > 0
                  ? reg.percentage
                  : childRegions.length > 0
                    ? Math.round(
                        (childRegions.reduce((s, c) => s + c.percentage, 0) /
                          childRegions.length) *
                          10
                      ) / 10
                    : 0;

              const hasDetails =
                (reg.areas && reg.areas.length > 0) ||
                childRegions.length > 0 ||
                (reg.offerings && reg.offerings.length > 0) ||
                (reg.tribalReputation && reg.tribalReputation.length > 0) ||
                (reg.bosses && reg.bosses.length > 0) ||
                (reg.sevenStatueLevel && reg.sevenStatueLevel > 0);

              return (
                <div
                  key={reg.id}
                  className={`relative overflow-hidden rounded-2xl border transition-all duration-300 ${
                    isExpanded ? 'md:col-span-2 lg:col-span-3' : ''
                  } ${
                    isExpanded
                      ? 'border-amber-300/75 bg-black/45 shadow-xl'
                      : 'border-white/10 bg-black/30 hover:border-amber-300/40'
                  }`}
                >
                  {/* Imagem de fundo oficial verificada da região (prioriza arte da HoYoLAB quando disponível) */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-40 transition-opacity duration-500"
                    style={{
                      backgroundImage: `url(${reg.backgroundUrl || reg.coverUrl || getRegionBackgroundImage(reg.name)})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center'
                    }}
                  />
                  <div className="nx-region-card-scrim pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070d1c]/95 via-[#070d1c]/75 to-[#070d1c]/50" />

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : reg.id)}
                    className="relative z-10 flex w-full flex-col p-4 text-left"
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {(() => {
                          const resolvedIcon =
                            getOfficialNationInsignia(reg.name) || reg.iconUrl;
                          if (resolvedIcon && !failedIcons[reg.id]) {
                            return (
                              <img
                                src={resolvedIcon}
                                alt={reg.name}
                                className="nx-nation-badge h-9 w-9 shrink-0 rounded-xl border border-white/15 bg-black/50 p-1 object-contain"
                                onError={() =>
                                  setFailedIcons((prev) => ({ ...prev, [reg.id]: true }))
                                }
                              />
                            );
                          }
                          const fbEl = getRegionFallbackElement(reg.name);
                          return (
                            <span className="nx-nation-badge flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/30 bg-amber-500/10 text-amber-300">
                              {fbEl ? (
                                <ElementIcon
                                  element={fbEl}
                                  className="h-5 w-5"
                                  color={ELEMENT_THEME[fbEl].color}
                                />
                              ) : (
                                <Compass className="h-4 w-4" />
                              )}
                            </span>
                          );
                        })()}
                        <div className="min-w-0">
                          <div className="truncate font-display text-sm font-bold text-white">
                            {reg.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            {reg.level > 0 && <span>Reputação Nv.{reg.level}</span>}
                            {reg.sevenStatueLevel && reg.sevenStatueLevel > 0 ? (
                              <span className="text-sky-300">
                                Estátua Nv.{reg.sevenStatueLevel}
                              </span>
                            ) : null}
                            {!reg.level && !reg.sevenStatueLevel && (
                              <span>Região Especial</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Medidor Circular Radial Vivo (anima 0% → N% na 1ª visualização!) */}
                      <div className="flex shrink-0 items-center gap-2.5">
                        <AnimatedRing
                          percent={displayPct}
                          size={48}
                          strokeWidth={3.2}
                          color={
                            ELEMENT_THEME[getRegionFallbackElement(reg.name) || 'Anemo'].color
                          }
                        />
                        <span className="rounded-full border border-white/10 bg-white/5 p-1.5 text-slate-300">
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* Painel Expandido com Detalhes Reais da Conta */}
                  {isExpanded && (
                    <div className="relative z-10 space-y-4 border-t border-white/10 bg-black/40 p-4">
                      {!hasDetails ? (
                        <p className="text-xs text-slate-400">
                          Esta região possui {displayPct}% de exploração concluída na sua conta (sem sub-áreas adicionais registradas).
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                          {/* Sub-áreas & Sub-regiões */}
                          {((reg.areas && reg.areas.length > 0) || childRegions.length > 0) && (
                            <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
                              <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
                                <MapPin className="h-3.5 w-3.5" />
                                Sub-áreas ({(reg.areas?.length || 0) + childRegions.length})
                              </h4>
                              <div className="space-y-2">
                                {childRegions.map((child) => (
                                  <div key={child.id} className="text-xs">
                                    <div className="mb-1 flex justify-between gap-2">
                                      <span className="truncate text-slate-200">{child.name}</span>
                                      <span className="font-mono font-bold text-amber-200">
                                        {child.percentage}%
                                      </span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                                      <div
                                        className="h-full rounded-full bg-sky-400"
                                        style={{ width: `${Math.min(100, child.percentage)}%` }}
                                      />
                                    </div>
                                  </div>
                                ))}
                                {(reg.areas || []).map((area) => (
                                  <div key={area.name} className="text-xs">
                                    <div className="mb-1 flex justify-between gap-2">
                                      <span className="truncate text-slate-200">{area.name}</span>
                                      <span className="font-mono font-bold text-amber-200">
                                        {area.percentage}%
                                      </span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                                      <div
                                        className="h-full rounded-full transition-all duration-700"
                                        style={{
                                          width: `${Math.min(100, area.percentage)}%`,
                                          backgroundColor:
                                            ELEMENT_THEME[
                                              getRegionFallbackElement(reg.name) || 'Anemo'
                                            ].color
                                        }}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Oferendas & Tribos de Natlan */}
                          {((reg.offerings && reg.offerings.length > 0) ||
                            (reg.tribalReputation && reg.tribalReputation.length > 0)) && (
                            <div className="space-y-3 rounded-xl border border-white/10 bg-black/35 p-3.5">
                              {reg.offerings && reg.offerings.length > 0 && (
                                <div>
                                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Oferendas &amp; Árvores
                                  </h4>
                                  <div className="space-y-2">
                                    {reg.offerings.map((off) => (
                                      <div
                                        key={off.name}
                                        className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/5 px-2.5 py-1.5 text-xs"
                                      >
                                        <div className="flex min-w-0 items-center gap-2">
                                          {off.iconUrl && (
                                            <img
                                              src={off.iconUrl}
                                              alt={off.name}
                                              className="h-5 w-5 shrink-0 object-contain"
                                            />
                                          )}
                                          <span className="truncate text-slate-200">
                                            {off.name}
                                          </span>
                                        </div>
                                        <span className="shrink-0 font-mono font-bold text-amber-200">
                                          Nv.{off.level}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {reg.tribalReputation && reg.tribalReputation.length > 0 && (
                                <div>
                                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-300">
                                    <Flame className="h-3.5 w-3.5" />
                                    Reputação Tribal
                                  </h4>
                                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                    {reg.tribalReputation.map((tribe) => (
                                      <div
                                        key={tribe.name}
                                        className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/5 px-2.5 py-1.5 text-[11px]"
                                      >
                                        <div className="flex min-w-0 items-center gap-1.5">
                                          {tribe.iconUrl && (
                                            <img
                                              src={tribe.iconUrl}
                                              alt={tribe.name}
                                              className="h-4 w-4 shrink-0 object-contain"
                                            />
                                          )}
                                          <span className="truncate text-slate-200">
                                            {tribe.name}
                                          </span>
                                        </div>
                                        <span className="shrink-0 font-mono font-bold text-orange-200">
                                          Nv.{tribe.level}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Chefes Derrotados na Região */}
                          {reg.bosses && reg.bosses.length > 0 && (
                            <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
                              <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                                <Swords className="h-3.5 w-3.5" />
                                Chefes da Região
                              </h4>
                              <div className="space-y-1.5">
                                {reg.bosses.map((boss) => (
                                  <div
                                    key={boss.name}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/5 px-2.5 py-1.5 text-xs"
                                  >
                                    <span className="truncate text-slate-200">
                                      {boss.name}
                                    </span>
                                    <span className="shrink-0 rounded-md bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-200">
                                      {boss.killNum}×
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Estátua dos Sete (quando sem sub-áreas mas com estátua) */}
                          {reg.sevenStatueLevel && reg.sevenStatueLevel > 0 ? (
                            <div className="flex items-center justify-between rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 text-xs lg:col-span-3">
                              <span className="flex items-center gap-2 font-semibold text-sky-200">
                                <Shield className="h-4 w-4" />
                                Estátua dos Sete de {reg.name}
                              </span>
                              <span className="font-mono text-sm font-extrabold text-white">
                                Nível {reg.sevenStatueLevel}
                              </span>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
