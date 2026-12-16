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
import { DOMAIN_SCHEDULE, THEME_PRESETS } from '@/lib/demo-data';
import { ELEMENT_THEME } from '@/lib/assets';
import type { CloudGameAccountSummary } from '@/lib/supabase-cloud';
import type { ElementType, HomeSectionsConfig, PlayerProfile, ThemeConfig } from '@/types/nexus';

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

const LAYOUT_DENSITY_OPTIONS: {
  id: ThemeConfig['layoutDensity'];
  label: string;
  desc: string;
}[] = [
  { id: 'compact', label: 'Compacto', desc: 'Mais informação por tela' },
  { id: 'comfortable', label: 'Confortável', desc: 'Equilíbrio ideal padrão' },
  { id: 'expanded', label: 'Abrangente', desc: 'Painéis mais amplos e abertos' }
];

const HOME_SECTION_LABELS: {
  key: keyof HomeSectionsConfig;
  label: string;
}[] = [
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
      {/* 1. Login da Conta na Nuvem (E-mail e Senha) */}
      <section className="nexus-celestial-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-emerald-400" />
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Conta Teyvat Nexus (E-mail &amp; Senha)
              </h2>
              <p className="text-xs text-slate-400">
                Entre com seu e-mail e senha cadastrados para carregar seus personagens, exploração e desejos salvos na nuvem.
              </p>
            </div>
          </div>
          {cloudUserEmail && (
            <span className="rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              Conectado à Nuvem
            </span>
          )}
        </div>

        {!cloudConfigured ? (
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            Conexão com a nuvem não configurada neste ambiente.
          </div>
        ) : cloudUserEmail ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
                  <Mail className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs font-bold text-white">{cloudUserEmail}</div>
                  <div className="text-[11px] text-slate-400">
                    {cloudAccounts.length > 0
                      ? `${cloudAccounts.length} conta(s) vinculada(s): ${cloudAccounts
                          .map((a) => `${a.nickname} (${a.uid})`)
                          .join(', ')}`
                      : 'Nenhuma conta de jogo vinculada ainda'}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={cloudAuthBusy}
                  onClick={() => void onRefreshCloud()}
                  className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${cloudAuthBusy ? 'animate-spin' : ''}`} />
                  Recarregar Nuvem
                </button>
                <button
                  type="button"
                  disabled={cloudAuthBusy}
                  onClick={() => void onSignOut()}
                  className="flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAuthMode('signin')}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  authMode === 'signin'
                    ? 'border-amber-300/70 bg-amber-400/15 text-white'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                Já tenho conta (Entrar)
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('signup')}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  authMode === 'signup'
                    ? 'border-amber-300/70 bg-amber-400/15 text-white'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                Criar nova conta
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Seu e-mail"
                className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
              />
              <input
                type="password"
                required
                autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha"
                className="rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={cloudAuthBusy}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                <LogIn className="h-3.5 w-3.5" />
                {cloudAuthBusy
                  ? 'Conectando...'
                  : authMode === 'signin'
                    ? 'Entrar com E-mail'
                    : 'Criar Conta'}
              </button>
            </div>

            {cloudAuthError && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {cloudAuthError}
              </div>
            )}
            {cloudAuthNotice && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                {cloudAuthNotice}
              </div>
            )}
          </form>
        )}
      </section>

      {/* 2. Sincronização Direta da Conta de Jogo */}
      <section className="nexus-celestial-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Sincronização do Jogo ({profile ? profile.sourceLabel : 'Não sincronizada'})
            </h2>
            <p className="text-xs text-slate-400">
              Todos os dados exibidos são estritamente reais da sua conta vinculada — nada é inventado.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenSyncModal('uid')}
              className="flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Buscar UID
            </button>
            <button
              type="button"
              onClick={() => onOpenSyncModal('cookies')}
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Conectar Cookies
            </button>
            <button
              type="button"
              onClick={() => onOpenSyncModal('json')}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <Upload className="h-3.5 w-3.5" />
              Importar JSON
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <span className="text-slate-400">Viajante / UID</span>
            <div className="mt-0.5 font-semibold text-white">
              {profile ? (
                <>
                  {profile.nickname} · <span className="font-mono">{profile.uid}</span>
                </>
              ) : (
                'Aguardando conta'
              )}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <span className="text-slate-400">Rank de Aventura</span>
            <div className="mt-0.5 font-semibold text-amber-300">
              {profile
                ? `AR ${profile.level}${profile.worldLevel > 0 ? ` · Mundo ${profile.worldLevel}` : ''}`
                : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <span className="text-slate-400">Abismo &amp; Conquistas</span>
            <div className="mt-0.5 font-semibold text-white">
              {profile
                ? `${profile.abyss} · ${profile.achievements.toLocaleString('pt-BR')} conquistas`
                : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <span className="text-slate-400">Diárias &amp; Expedições</span>
            <div className="mt-0.5 font-semibold text-emerald-300">
              {note
                ? `${note.finishedTaskNum}/${note.totalTaskNum} Diárias · ${note.expeditionFinished}/${note.expeditionTotal} Expedições`
                : 'Conecte via Cookies'}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Configurações do Site (dentro da aba Conta) */}
      <section className="nexus-celestial-card rounded-2xl p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-amber-300" />
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Configurações do Site
              </h3>
              <p className="text-[11px] text-slate-400">
                Modo claro/noturno, animações elementais, estilo de layout, blocos iniciais, cores RGB e fotos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenThemeStudio}
            className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
          >
            <Palette className="h-3.5 w-3.5" />
            Abrir Estúdio RGB &amp; Fotos
          </button>
        </div>

        <div className="space-y-3">
          {/* Linha 1: Modo Claro/Noturno + Animações */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3.5">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  {isLight ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-sky-400" />
                  )}
                  Aparência: Modo Claro / Noturno
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Alterne instantaneamente entre o tema galáctico noturno e o modo claro de alto contraste.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleColorMode}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  isLight
                    ? 'border-amber-400/60 bg-amber-400/20 text-amber-300'
                    : 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                }`}
              >
                {isLight ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {isLight ? 'Modo Claro' : 'Modo Noturno'}
              </button>
            </div>

            <div className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    Animações dos 7 Elementos
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Escolha a intensidade e ative ou desative cada elemento individualmente.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleAnimations}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    animationsOn
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-slate-400'
                  }`}
                >
                  {animationsOn ? 'Ativadas' : 'Desativadas'}
                </button>
              </div>

              {/* Controle de Intensidade */}
              <div className="flex items-center gap-3 text-[11px]">
                <span className="shrink-0 text-slate-400">Intensidade</span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={Math.round((theme.animationIntensity ?? 0.75) * 100)}
                  onChange={(e) =>
                    onUpdateTheme({ animationIntensity: Number(e.target.value) / 100 })
                  }
                  className="flex-1 accent-amber-400"
                />
                <span className="w-9 text-right font-mono font-bold text-amber-300">
                  {Math.round((theme.animationIntensity ?? 0.75) * 100)}%
                </span>
              </div>

              {/* Ativar / Desativar por Elemento Individual */}
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(ELEMENT_THEME) as ElementType[]).map((el) => {
                  const elOn = theme.enabledElements?.[el] ?? true;
                  return (
                    <button
                      key={el}
                      type="button"
                      onClick={() =>
                        onUpdateTheme({
                          enabledElements: {
                            Pyro: theme.enabledElements?.Pyro ?? true,
                            Hydro: theme.enabledElements?.Hydro ?? true,
                            Cryo: theme.enabledElements?.Cryo ?? true,
                            Electro: theme.enabledElements?.Electro ?? true,
                            Anemo: theme.enabledElements?.Anemo ?? true,
                            Geo: theme.enabledElements?.Geo ?? true,
                            Dendro: theme.enabledElements?.Dendro ?? true,
                            [el]: !elOn
                          }
                        })
                      }
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                        elOn
                          ? ELEMENT_THEME[el].badgeClass
                          : 'border-white/10 bg-white/5 text-slate-500 line-through'
                      }`}
                    >
                      {el}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Linha 2: Estilo de Layout + Temas Rápidos */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-white">
                <Layout className="h-3.5 w-3.5 text-sky-400" />
                Estilo do Layout
              </div>
              <div className="grid grid-cols-3 gap-2">
                {LAYOUT_DENSITY_OPTIONS.map((opt) => {
                  const active = theme.layoutDensity === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateTheme({ layoutDensity: opt.id })}
                      className={`rounded-xl border p-2 text-left transition ${
                        active
                          ? 'border-amber-300/70 bg-amber-400/15 text-white'
                          : 'border-white/10 bg-white/5 text-slate-400 hover:border-white/25 hover:text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="mt-0.5 text-[10px] leading-tight text-slate-400">
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Palette className="h-3.5 w-3.5 text-amber-300" />
                  Temas Rápidos
                </span>
                <span className="text-[10px] text-slate-400">RGB livre no Estúdio</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {THEME_PRESETS.map((preset) => {
                  const active = theme.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateTheme({
                          presetId: preset.id,
                          styleId: preset.styleId,
                          accentHex: preset.accentHex,
                          borderHex: preset.borderHex,
                          glassOpacity: preset.glassOpacity,
                          blurPx: preset.blurPx
                        })
                      }
                      className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                        active
                          ? 'border-amber-300 bg-white/10 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-white/25"
                        style={{ background: preset.previewGradient }}
                      />
                      <span className="truncate text-[11px] font-semibold">
                        {preset.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Linha 3: Blocos Visíveis na Tela Inicial */}
          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                Personalizar Blocos da Tela Inicial (Visão Geral)
              </span>
              <span className="text-[11px] text-slate-400">
                Escolha o que aparece na sua página inicial
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {HOME_SECTION_LABELS.map((sec) => {
                const visible = theme.homeSections?.[sec.key] ?? true;
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() =>
                      onUpdateTheme({
                        homeSections: {
                          ...theme.homeSections,
                          [sec.key]: !visible
                        }
                      })
                    }
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      visible
                        ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
                        : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {visible ? (
                      <Eye className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    {sec.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Resina Real da Conta + Calendário Oficial de Domínios */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="nexus-glass rounded-2xl p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Clock className="h-4 w-4 text-sky-400" />
              Resina Real da Conta
            </h3>
            {note ? (
              <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                Tempo Real
              </span>
            ) : (
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] text-slate-400">
                Aguardando Cookies
              </span>
            )}
          </div>

          {note ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <div className="flex items-end justify-between">
                  <div>
                    <span className="text-xs text-slate-400">Resina Atual</span>
                    <div className="font-mono text-3xl font-extrabold text-white">
                      {note.currentResin}
                      <span className="text-base font-normal text-slate-400">
                        /{note.maxResin}
                      </span>
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="text-slate-400">Cheia às</div>
                    <div className="font-mono font-bold text-sky-300">{etaLabel}</div>
                  </div>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-amber-300"
                    style={{
                      width: `${Math.min(100, Math.round((note.currentResin / Math.max(1, note.maxResin)) * 100))}%`
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <span className="text-slate-400">Tempo p/ encher</span>
                  <div className="mt-0.5 font-mono text-sm font-bold text-sky-300">
                    {recoverySecs <= 0 ? 'Completa' : `${recHours}h ${recMins}m`}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <span className="text-slate-400">Diárias</span>
                  <div className="mt-0.5 font-mono text-sm font-bold text-emerald-300">
                    {note.finishedTaskNum}/{note.totalTaskNum}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <span className="text-slate-400">Expedições</span>
                  <div className="mt-0.5 font-mono text-sm font-bold text-amber-300">
                    {note.expeditionFinished}/{note.expeditionTotal}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-white/15 bg-black/25 p-5 text-center">
              <p className="text-xs text-slate-300">
                Nenhum dado inventado: para acompanhar a <strong>resina exata em tempo real</strong>, diárias e expedições do UID{' '}
                <span className="font-mono text-amber-200">{profile?.uid || 'vinculado'}</span>, conecte sua sessão via Cookies.
              </p>
              <button
                type="button"
                onClick={() => onOpenSyncModal('cookies')}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Conectar Cookies para Resina Real
              </button>
            </div>
          )}
        </section>

        <section className="nexus-glass rounded-2xl p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">
                Domínios de Talentos &amp; Farm
              </h3>
              <p className="text-xs text-slate-400">
                Calendário oficial de livros por dia da semana.
              </p>
            </div>
            <select
              value={selectedDay}
              onChange={(e) =>
                setSelectedDay(
                  e.target.value as 'mon_thu' | 'tue_fri' | 'wed_sat' | 'sun'
                )
              }
              className="rounded-xl border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
            >
              <option value="mon_thu">Seg / Qui</option>
              <option value="tue_fri">Ter / Sex</option>
              <option value="wed_sat">Qua / Sáb</option>
              <option value="sun">Domingo (Todos)</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {scheduleItems.map((item) => {
              const done = Boolean(domainDone[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleDomain(item.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                    done
                      ? 'border-emerald-400/35 bg-emerald-500/10 opacity-70'
                      : 'border-white/10 bg-black/30 hover:border-white/25'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      {done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                      <span className={done ? 'line-through' : ''}>{item.title}</span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {item.region}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{item.chars}</p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-200">
                    {item.domain}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
