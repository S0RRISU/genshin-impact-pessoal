'use client';

import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Layout,
  LogIn,
  LogOut,
  Mail,
  Moon,
  Palette,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  Upload
} from 'lucide-react';
import { DOMAIN_SCHEDULE } from '@/lib/demo-data';
import type { CloudGameAccountSummary } from '@/lib/supabase-cloud';
import type { HomeSectionsConfig, PlayerProfile, ThemeConfig } from '@/types/nexus';

interface AccountViewProps {
  profile: PlayerProfile | null;
  cloudUserEmail: string | null;
  cloudAuthBusy: boolean;
  cloudAuthError: string | null;
  cloudAuthNotice: string | null;
  cloudConfigured: boolean;
  cloudAccounts: CloudGameAccountSummary[];
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefreshCloud: () => Promise<void>;
  domainDone: Record<string, boolean>;
  onToggleDomain: (id: string) => void;
  onOpenSyncModal: (mode?: 'uid' | 'cookies' | 'json') => void;
  theme: ThemeConfig;
  onToggleAnimations: () => void;
  onToggleColorMode: () => void;
  onOpenThemeStudio: () => void;
  onUpdateTheme: (patch: Partial<ThemeConfig>) => void;
}

type AccountSubTab = 'sync' | 'routine' | 'prefs';

const LAYOUT_DENSITY_OPTIONS: Array<{
  id: ThemeConfig['layoutDensity'];
  label: string;
}> = [
  { id: 'compact', label: 'Compacto' },
  { id: 'comfortable', label: 'Confortável' },
  { id: 'expanded', label: 'Abrangente' }
];

const HOME_SECTION_LABELS: Array<{
  key: keyof HomeSectionsConfig;
  label: string;
}> = [
  { key: 'hero', label: 'Banner Principal' },
  { key: 'roster', label: 'Avatares do Elenco' },
  { key: 'kpis', label: 'Cards de Resumo' },
  { key: 'exploration', label: 'Evolução Regional' },
  { key: 'panels', label: 'Painéis Inferiores' }
];

export function AccountView({
  profile,
  cloudUserEmail,
  cloudAuthBusy,
  cloudAuthError,
  cloudAuthNotice,
  cloudConfigured,
  cloudAccounts,
  onSignIn,
  onSignUp,
  onSignOut,
  onRefreshCloud,
  domainDone,
  onToggleDomain,
  onOpenSyncModal,
  theme,
  onToggleAnimations,
  onToggleColorMode,
  onOpenThemeStudio,
  onUpdateTheme
}: AccountViewProps) {
  const [subTab, setSubTab] = useState<AccountSubTab>('sync');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [selectedDay, setSelectedDay] = useState<
    'mon_thu' | 'tue_fri' | 'wed_sat' | 'sun'
  >(() => {
    const d = new Date().getDay();
    if (d === 0) return 'sun';
    if (d === 1 || d === 4) return 'mon_thu';
    if (d === 2 || d === 5) return 'tue_fri';
    return 'wed_sat';
  });

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (authMode === 'signin') {
      await onSignIn(email.trim(), password);
    } else {
      await onSignUp(email.trim(), password);
    }
  };

  const animationsOn = theme.ambientEffect !== 'off';
  const isLight = theme.colorMode === 'light';
  const note = profile?.realtimeNote ?? null;

  const recoverySecs = note?.resinRecoverySeconds ?? 0;
  const recHours = Math.floor(recoverySecs / 3600);
  const recMins = Math.floor((recoverySecs % 3600) / 60);
  const etaLabel = !note
    ? '—'
    : recoverySecs <= 0
      ? 'Completa agora'
      : new Date(Date.now() + recoverySecs * 1000).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit'
        });

  const scheduleItems = DOMAIN_SCHEDULE[selectedDay];

  return (
    <div className="space-y-4">
      {/* Cabeçalho compacto + Seletor de 3 sub-abas limpas */}
      <div className="nexus-celestial-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div>
          <h2 className="font-display text-lg font-extrabold text-white">
            Central da Conta
          </h2>
          <p className="text-xs text-slate-400">
            {profile
              ? `${profile.nickname} · UID ${profile.uid} · ${profile.characters.length} personagens`
              : 'Conecte sua conta na nuvem ou seu UID para sincronizar o perfil.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-black/30 p-1">
          {(
            [
              { id: 'sync' as AccountSubTab, label: 'Conta & Sync', icon: Cloud },
              { id: 'routine' as AccountSubTab, label: 'Rotina & Domínios', icon: Clock },
              { id: 'prefs' as AccountSubTab, label: 'Preferências', icon: Settings }
            ]
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subTab === id
                  ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ABA 1: CONTA & SINCRONIZAÇÃO */}
      {subTab === 'sync' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Login na Nuvem */}
          <section className="nexus-glass rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <Cloud className="h-4 w-4 text-emerald-400" />
                Conta na Nuvem
              </h3>
              {cloudUserEmail && (
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  Conectado
                </span>
              )}
            </div>

            {!cloudConfigured ? (
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                Nuvem indisponível neste ambiente. Use o UID ou Cookies ao lado.
              </div>
            ) : cloudUserEmail ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-white">{cloudUserEmail}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {cloudAccounts.length > 0
                        ? cloudAccounts.map((a) => `${a.nickname} (${a.uid})`).join(' · ')
                        : 'Nenhuma conta vinculada ainda'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={cloudAuthBusy}
                    onClick={() => void onRefreshCloud()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${cloudAuthBusy ? 'animate-spin' : ''}`} />
                    Atualizar Nuvem
                  </button>
                  <button
                    type="button"
                    disabled={cloudAuthBusy}
                    onClick={() => void onSignOut()}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sair
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAuthMode('signin')}
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                      authMode === 'signin'
                        ? 'border-amber-300/70 bg-amber-400/15 text-white'
                        : 'border-white/10 bg-white/5 text-slate-400'
                    }`}
                  >
                    Entrar
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                      authMode === 'signup'
                        ? 'border-amber-300/70 bg-amber-400/15 text-white'
                        : 'border-white/10 bg-white/5 text-slate-400'
                    }`}
                  >
                    Criar Conta
                  </button>
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Seu e-mail"
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Sua senha"
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
                {cloudAuthError && (
                  <div className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200">
                    {cloudAuthError}
                  </div>
                )}
                {cloudAuthNotice && (
                  <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-200">
                    {cloudAuthNotice}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={cloudAuthBusy}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {authMode === 'signin' ? 'Entrar na Nuvem' : 'Criar Conta'}
                </button>
              </form>
            )}
          </section>

          {/* Sincronização do Jogo */}
          <section className="nexus-glass rounded-2xl p-5">
            <h3 className="mb-1 flex items-center gap-2 font-display text-sm font-bold text-white">
              <KeyRound className="h-4 w-4 text-amber-300" />
              Sincronizar Genshin Impact
            </h3>
            <p className="mb-3.5 text-xs text-slate-400">
              Escolha como deseja puxar seus personagens, builds e exploração:
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => onOpenSyncModal('uid')}
                className="flex w-full items-center justify-between rounded-xl border border-white/12 bg-black/30 px-3.5 py-3 text-left transition hover:border-amber-300/60"
              >
                <div>
                  <div className="text-xs font-bold text-white">Conectar pelo Meu UID (Mais Fácil)</div>
                  <div className="text-[11px] text-slate-400">
                    Basta digitar os 9 dígitos do seu perfil no jogo — com guia passo a passo
                  </div>
                </div>
                <span className="rounded-lg bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                  Conectar
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenSyncModal('cookies')}
                className="flex w-full items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/5 px-3.5 py-3 text-left transition hover:border-emerald-400/60"
              >
                <div>
                  <div className="text-xs font-bold text-white">Conta Completa HoYoLAB (Opcional)</div>
                  <div className="text-[11px] text-slate-400">
                    Mostra onde copiar os cookies no site da HoYoLAB para liberar todo o elenco e Resina
                  </div>
                </div>
                <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
                  Guia
                </span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ABA 2: ROTINA & DOMÍNIOS */}
      {subTab === 'routine' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <section className="nexus-glass rounded-2xl p-5 lg:col-span-5">
            <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-white">
              <Clock className="h-4 w-4 text-sky-400" />
              Resina Original em Tempo Real
            </h3>

            {note ? (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-2xl font-extrabold text-sky-300">
                    {note.currentResin} / {note.maxResin}
                  </span>
                  <span className="text-xs text-slate-400">
                    {recoverySecs <= 0
                      ? 'Completa!'
                      : `Cheia às ${etaLabel} (${recHours}h ${recMins}m)`}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-200"
                    style={{
                      width: `${Math.min(100, Math.round((note.currentResin / note.maxResin) * 100))}%`
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="rounded-xl border border-white/10 bg-black/25 p-2.5">
                    <span className="text-slate-400">Comissões</span>
                    <div className="font-mono text-sm font-bold text-white">
                      {note.finishedTaskNum}/{note.totalTaskNum}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/25 p-2.5">
                    <span className="text-slate-400">Expedições</span>
                    <div className="font-mono text-sm font-bold text-white">
                      {note.expeditionFinished}/{note.expeditionTotal}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-black/25 p-4 text-xs text-slate-400">
                Conecte via <strong className="text-white">Cookies HoYoLAB</strong> ou conta na nuvem para acompanhar sua Resina ao vivo.
              </div>
            )}

            <a
              href="https://act.hoyolab.com/ys/event/signin-sea-v3/index.html?act_id=e202102251931481"
              target="_blank"
              rel="noreferrer"
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300/35 bg-amber-400/10 px-3.5 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/20"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Abrir Check-in Diário Oficial HoYoLAB
            </a>
          </section>

          <section className="nexus-glass rounded-2xl p-5 lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-white">
                Domínios do Dia
              </h3>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['mon_thu', 'Seg / Qui'],
                    ['tue_fri', 'Ter / Sex'],
                    ['wed_sat', 'Qua / Sáb'],
                    ['sun', 'Dom (Todos)']
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedDay(k)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      selectedDay === k
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {scheduleItems.map((item) => {
                const done = Boolean(domainDone[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onToggleDomain(item.id)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      done
                        ? 'border-emerald-400/45 bg-emerald-500/10 text-emerald-200'
                        : 'border-white/10 bg-black/25 text-slate-200 hover:border-amber-300/45'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-semibold">{item.title}</div>
                      <div className="truncate text-[10px] text-slate-400">
                        {item.region} · {item.domain}
                      </div>
                    </div>
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        done ? 'text-emerald-400' : 'text-slate-600'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ABA 3: PREFERÊNCIAS RÁPIDAS */}
      {subTab === 'prefs' && (
        <section className="nexus-glass space-y-4 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Aparência &amp; Layout
              </h3>
              <p className="text-xs text-slate-400">
                Ajustes rápidos de visualização. Para temas e papéis de parede, abra Aparência.
              </p>
            </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    if ('caches' in window) {
                      const keys = await caches.keys();
                      await Promise.all(keys.map((k) => caches.delete(k)));
                    }
                    sessionStorage.clear();
                  } catch {
                    // ignora
                  }
                  window.location.reload();
                }}
                className="flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Limpar Cache
              </button>
              <button
                type="button"
                onClick={onOpenThemeStudio}
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950 shadow transition hover:brightness-110"
              >
                <Palette className="h-3.5 w-3.5" />
                Abrir Aparência
              </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={onToggleColorMode}
              className="flex items-center justify-between rounded-xl border border-white/12 bg-black/25 px-3.5 py-3 text-xs font-semibold text-white transition hover:border-amber-300/50"
            >
              <span className="flex items-center gap-2">
                {isLight ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-sky-300" />
                )}
                Tema
              </span>
              <span className="text-amber-300">{isLight ? 'Claro' : 'Noturno'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleAnimations}
              className="flex items-center justify-between rounded-xl border border-white/12 bg-black/25 px-3.5 py-3 text-xs font-semibold text-white transition hover:border-amber-300/50"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-300" />
                Animações
              </span>
              <span className={animationsOn ? 'text-emerald-300' : 'text-slate-400'}>
                {animationsOn ? 'Ativas' : 'Desligadas'}
              </span>
            </button>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-black/25 px-3.5 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-white">
                <Layout className="h-4 w-4 text-sky-400" />
                Densidade
              </span>
              <div className="flex gap-1">
                {LAYOUT_DENSITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateTheme({ layoutDensity: opt.id })}
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                      theme.layoutDensity === opt.id
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Intensidade do Fundo Elemental</span>
                  <span className="font-mono font-bold text-emerald-300">
                    {Math.round((theme.animationIntensity ?? 0.75) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={theme.animationIntensity ?? 0.75}
                  onChange={(e) =>
                    onUpdateTheme({ animationIntensity: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  onUpdateTheme({
                    foregroundIntensity: (theme.foregroundIntensity ?? 0.8) > 0 ? 0 : 0.85
                  })
                }
                className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3.5 py-3 text-xs font-semibold text-white transition hover:border-amber-300/50"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-sky-300" />
                  Efeitos Elementais na Frente
                </span>
                <span
                  className={
                    (theme.foregroundIntensity ?? 0.8) > 0
                      ? 'text-emerald-300'
                      : 'text-slate-400'
                  }
                >
                  {(theme.foregroundIntensity ?? 0.8) > 0 ? 'Ativos' : 'Desligados'}
                </span>
              </button>
            </div>
          </div>

          <div className="border-t border-white/10 pt-3">
            <div className="mb-2 text-xs font-semibold text-slate-300">
              Seções visíveis na Tela Inicial
            </div>
            <div className="flex flex-wrap gap-2">
              {HOME_SECTION_LABELS.map(({ key, label }) => {
                const visible = theme.homeSections?.[key] !== false;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      onUpdateTheme({
                        homeSections: {
                          ...theme.homeSections,
                          [key]: !visible
                        }
                      })
                    }
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                      visible
                        ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                        : 'border-white/10 bg-black/25 text-slate-400'
                    }`}
                  >
                    {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
