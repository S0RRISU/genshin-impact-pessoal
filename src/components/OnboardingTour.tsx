'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  KeyRound,
  Loader2,
  LogIn,
  Palette,
  Search,
  Sparkles,
  Target,
  UserPlus,
  UserSquare2,
  X
} from 'lucide-react';
import { NexusCrest } from '@/components/NexusCrest';
import type { MainTab } from '@/types/nexus';

interface OnboardingTourProps {
  open: boolean;
  hasProfile: boolean;
  supabaseConfigured: boolean;
  cloudAuthBusy: boolean;
  cloudAuthError: string | null;
  cloudAuthNotice: string | null;
  loadingUid: boolean;
  onClose: (markDone?: boolean) => void;
  onOpenUidModal: () => void;
  onSubmitUid: (uid: string) => Promise<void> | void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string) => Promise<void>;
  onNavigateTab: (tab: MainTab) => void;
  onOpenThemeStudio: () => void;
}

interface TourStep {
  badge: string;
  title: string;
  subtitle: string;
  bullets: string[];
  accent: string;
  icon: typeof Sparkles;
  previewTab?: MainTab;
}

const TOUR_STEPS: TourStep[] = [
  {
    badge: 'Boas-vindas · 1/5',
    title: 'Bem-vindo ao Teyvat Nexus 2.0',
    subtitle:
      'Seu painel completo de Genshin Impact: vitrine animada, avaliação real de builds ideais, pré-farm inteligente, calculadora de desejos e exploração.',
    bullets: [
      '100% gratuito e salvo no seu navegador (ou sincronizado na nuvem via conta).',
      'Nenhum dado é pré-carregado: você começa limpo e conecta apenas a sua conta.',
      'Você pode rever este guia quando quiser clicando no botão "?" no topo.'
    ],
    accent: '#f59e0b',
    icon: Sparkles,
    previewTab: 'overview'
  },
  {
    badge: 'Conexão · 2/5',
    title: 'Conecte por UID ou Login Completo',
    subtitle:
      'Escolha a forma mais prática para carregar seus personagens em segundos:',
    bullets: [
      'Apenas UID (rápido): informe seu UID de 9–10 dígitos para puxar até 12 personagens da sua vitrine pública com artefatos e armas.',
      'Conta + HoYoLAB (completo): faça login na aba Conta para liberar TODO o elenco, Resina em tempo real, Abismo, Teatro e Exploração.',
      'Seus dados ficam protegidos e nunca são compartilhados com outros usuários.'
    ],
    accent: '#34d399',
    icon: KeyRound,
    previewTab: 'account'
  },
  {
    badge: 'Vitrine & Builds · 3/5',
    title: 'Cards Animados & Selos SS · IDEAL',
    subtitle:
      'Explore seus personagens com visual de carta colecionável e diagnóstico inteligente:',
    bullets: [
      'Passe o mouse nos cards em Personagens para ativar a aura elemental, cutscene 5★ e efeito TCG animado.',
      'Clique em qualquer personagem para abrir a Ficha Panorâmica estilo Enka com tooltips reais de C1–C6 e Talentos.',
      'Em Builds Ideais, cada personagem é avaliado pelo papel real dele (DPS, Suporte, DEF, Vida, Prof.) com selos dourados SS.'
    ],
    accent: '#fbbf24',
    icon: Award,
    previewTab: 'rankings'
  },
  {
    badge: 'Planejamento · 4/5',
    title: 'Metas 2.0, Desejos & Exploração',
    subtitle:
      'Planeje seus próximos banners e farm semanal sem precisar de planilhas:',
    bullets: [
      'Metas & Planos 2.0: cria sugestões automáticas da sua conta em 1 clique e calcula quanta Resina e quantos dias faltam.',
      'Desejos 2.0: acompanha seu Pity 5★/4★, curva real de probabilidade (Soft/Hard Pity) e planejador de Gemas Essenciais.',
      'Exploração: veja seu progresso nas 8 nações de Teyvat, estátuas, oferendas e reputação.'
    ],
    accent: '#38bdf8',
    icon: Target,
    previewTab: 'goals'
  },
  {
    badge: 'Atalhos & Visual · 5/5',
    title: 'Estúdio RGB & Busca Rápida (Ctrl+K)',
    subtitle:
      'Deixe o Teyvat Nexus com a sua cara e navegue como um profissional:',
    bullets: [
      'Aperte Ctrl+K (ou clique em Busca) de qualquer tela para achar qualquer personagem, arma ou aba instantaneamente.',
      'Alterne entre Modo Noturno e Modo Claro (Alabastro de Celestia) no topo, ou personalize cores e fundos no Estúdio RGB.',
      'Pronto para começar? Clique abaixo para digitar seu UID agora ou explorar o site!'
    ],
    accent: '#c084fc',
    icon: Palette,
    previewTab: 'overview'
  }
];

export function OnboardingTour({
  open,
  hasProfile,
  supabaseConfigured,
  cloudAuthBusy,
  cloudAuthError,
  cloudAuthNotice,
  loadingUid,
  onClose,
  onOpenUidModal,
  onSubmitUid,
  onSignIn,
  onSignUp,
  onNavigateTab,
  onOpenThemeStudio
}: OnboardingTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [connectTab, setConnectTab] = useState<'uid' | 'login' | 'signup'>('uid');
  const [uidInput, setUidInput] = useState('');
  const [uidErr, setUidErr] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [connectedNow, setConnectedNow] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
    setConnectedNow(false);
    setUidErr(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(true);
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft') {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleTourUid = async (e: FormEvent) => {
    e.preventDefault();
    const clean = uidInput.trim();
    if (!/^\d{9,10}$/.test(clean)) {
      setUidErr('Digite um UID válido com 9 ou 10 dígitos.');
      return;
    }
    setUidErr(null);
    await onSubmitUid(clean);
    setConnectedNow(true);
  };

  const handleTourAuth = async (e: FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !passInput) return;
    if (connectTab === 'signup') {
      await onSignUp(emailInput.trim(), passInput);
    } else {
      await onSignIn(emailInput.trim(), passInput);
      setConnectedNow(true);
    }
  };

  if (!open) return null;

  const step = TOUR_STEPS[stepIdx];
  const Icon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;
  const progressPct = Math.round(((stepIdx + 1) / TOUR_STEPS.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-md"
      onClick={() => onClose(true)}
    >
      <div
        className="nexus-glass relative w-full max-w-xl overflow-hidden rounded-3xl border border-amber-300/40 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra de progresso superior */}
        <div className="h-1.5 w-full bg-white/10">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${progressPct}%`,
              background: `linear-gradient(90deg, ${step.accent}, #fde68a)`
            }}
          />
        </div>

        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-lg"
              style={{
                borderColor: `${step.accent}66`,
                backgroundColor: `${step.accent}20`
              }}
            >
              {isFirst ? (
                <NexusCrest className="h-7 w-7" />
              ) : (
                <Icon className="h-5 w-5" style={{ color: step.accent }} />
              )}
            </div>
            <div>
              <span
                className="inline-block rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider"
                style={{
                  borderColor: `${step.accent}55`,
                  backgroundColor: `${step.accent}18`,
                  color: step.accent
                }}
              >
                {step.badge}
              </span>
              <h2 className="mt-1 font-display text-lg font-extrabold text-white sm:text-xl">
                {step.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(true)}
            aria-label="Fechar tutorial"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Conteúdo */}
        <div className="space-y-4 px-6 py-4">
          <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
            {step.subtitle}
          </p>

          <ul className="space-y-2">
            {step.bullets.map((line, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-xs leading-relaxed text-slate-200"
              >
                <span
                  className="mt-1 h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: step.accent }}
                />
                <span>{line}</span>
              </li>
            ))}
          </ul>

          {/* Ação contextual inteligente do passo 2: UID ou Login direto dentro do Tutorial! */}
          {stepIdx === 1 && (
            <div className="rounded-2xl border border-emerald-400/30 bg-black/35 p-3.5">
              {hasProfile || connectedNow ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Conta conectada! Pode avançar o tutorial para conhecer os recursos.
                </div>
              ) : (
                <>
                  <div className="mb-2.5 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
                    <button
                      type="button"
                      onClick={() => setConnectTab('uid')}
                      className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                        connectTab === 'uid'
                          ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Search className="h-3 w-3" />
                      UID
                    </button>
                    <button
                      type="button"
                      onClick={() => setConnectTab('login')}
                      className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                        connectTab === 'login'
                          ? 'bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <LogIn className="h-3 w-3" />
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => setConnectTab('signup')}
                      className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                        connectTab === 'signup'
                          ? 'bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <UserPlus className="h-3 w-3" />
                      Criar Conta
                    </button>
                  </div>

                  {connectTab === 'uid' ? (
                    <form onSubmit={handleTourUid} className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={uidInput}
                          onChange={(e) => setUidInput(e.target.value)}
                          placeholder="Digite seu UID (ex: 600000001)"
                          className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={loadingUid}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-60"
                        >
                          {loadingUid ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Search className="h-3.5 w-3.5" />
                          )}
                          Carregar
                        </button>
                      </div>
                      {uidErr && (
                        <div className="text-[11px] text-rose-300">{uidErr}</div>
                      )}
                    </form>
                  ) : (
                    <form onSubmit={handleTourAuth} className="space-y-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="email"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          placeholder="Seu e-mail"
                          required
                          className="rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-300 focus:outline-none"
                        />
                        <input
                          type="password"
                          value={passInput}
                          onChange={(e) => setPassInput(e.target.value)}
                          placeholder="Sua senha (mín. 6)"
                          required
                          minLength={6}
                          className="rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-300 focus:outline-none"
                        />
                      </div>
                      {cloudAuthError && (
                        <div className="text-[11px] text-rose-300">{cloudAuthError}</div>
                      )}
                      {cloudAuthNotice && (
                        <div className="text-[11px] text-emerald-300">{cloudAuthNotice}</div>
                      )}
                      <button
                        type="submit"
                        disabled={cloudAuthBusy || !supabaseConfigured}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 py-2 text-xs font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-60"
                      >
                        {cloudAuthBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <KeyRound className="h-3.5 w-3.5" />
                        )}
                        {connectTab === 'signup' ? 'Criar Conta agora' : 'Entrar agora'}
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          )}

          {stepIdx === 4 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {!hasProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose(true);
                    onOpenUidModal();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:brightness-110"
                >
                  <UserSquare2 className="h-3.5 w-3.5" />
                  Começar com meu UID
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose(true);
                  onOpenThemeStudio();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/45 bg-purple-500/15 px-3.5 py-2 text-xs font-bold text-purple-200 transition hover:bg-purple-500/25"
              >
                <Palette className="h-3.5 w-3.5" />
                Abrir Estúdio RGB
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose(true);
                  onNavigateTab('exploration');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25"
              >
                <Compass className="h-3.5 w-3.5" />
                Ver Exploração
              </button>
            </div>
          )}
        </div>

        {/* Rodapé com navegação */}
        <div className="flex items-center justify-between border-t border-white/10 px-6 py-4">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.badge}
                type="button"
                onClick={() => setStepIdx(idx)}
                aria-label={`Ir para passo ${idx + 1}`}
                className="h-2 rounded-full transition-all"
                style={{
                  width: idx === stepIdx ? '22px' : '8px',
                  backgroundColor:
                    idx === stepIdx ? step.accent : 'rgba(148, 163, 184, 0.35)'
                }}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isLast && (
              <button
                type="button"
                onClick={() => onClose(true)}
                className="rounded-xl px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-white"
              >
                Pular
              </button>
            )}
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={() => onClose(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-4 py-1.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110"
              >
                Concluir Tutorial
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const next = Math.min(TOUR_STEPS.length - 1, stepIdx + 1);
                  setStepIdx(next);
                  const nextTab = TOUR_STEPS[next]?.previewTab;
                  if (nextTab) onNavigateTab(nextTab);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-4 py-1.5 text-xs font-extrabold text-slate-950 transition hover:brightness-110"
              >
                Próximo
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
