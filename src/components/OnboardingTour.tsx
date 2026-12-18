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

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface TourStep {
  id: string;
  kind: 'welcome' | 'connect' | 'spotlight';
  badge: string;
  title: string;
  description: string;
  tip?: string;
  accent: string;
  icon: typeof Sparkles;
  targetSelector?: string;
  navigateTo?: MainTab;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    kind: 'welcome',
    badge: 'Passo 1 de 8 · Apresentação',
    title: 'Bem-vindo ao Teyvat Nexus',
    description:
      'Vamos fazer um tour rápido pelo site. Primeiro conecte seu UID ou conta, e depois eu mostro cada área direto na tela.',
    accent: '#f59e0b',
    icon: Sparkles,
    navigateTo: 'overview'
  },
  {
    id: 'connect',
    kind: 'connect',
    badge: 'Passo 2 de 8 · Sua Conta',
    title: 'Conecte seu UID ou Faça Login',
    description:
      'Digite seu UID público para carregar até 12 personagens na hora, ou entre na sua conta para sincronizar elenco completo, Resina e Exploração.',
    accent: '#34d399',
    icon: KeyRound,
    navigateTo: 'overview'
  },
  {
    id: 'showcase',
    kind: 'spotlight',
    badge: 'Passo 3 de 8 · Vitrine',
    title: 'Galeria de Personagens & Cards',
    description:
      'Aqui ficam seus cards colecionáveis. Passe o mouse para ativar a aura elemental e animações, ou clique em qualquer personagem para abrir a Ficha Panorâmica estilo Enka.',
    tip: 'Dica: na ficha, passe o mouse nas constelações (C1–C6) e talentos para ver a descrição oficial em português.',
    accent: '#f59e0b',
    icon: UserSquare2,
    targetSelector: '[data-tour="nav-showcase"]',
    navigateTo: 'showcase'
  },
  {
    id: 'rankings',
    kind: 'spotlight',
    badge: 'Passo 4 de 8 · Builds',
    title: 'Builds Ideais & Selo SS',
    description:
      'Cada personagem é avaliado pelo papel real dele (DPS, Suporte, DEF, Vida, Prof. ou Recarga). Builds fechadas ganham o selo dourado SS · IDEAL com aura animada!',
    accent: '#fbbf24',
    icon: Award,
    targetSelector: '[data-tour="nav-rankings"]',
    navigateTo: 'rankings'
  },
  {
    id: 'goals',
    kind: 'spotlight',
    badge: 'Passo 5 de 8 · Pré-Farm',
    title: 'Metas & Pré-Farm',
    description:
      'Escolha o personagem e a arma que deseja conquistar e acompanhe materiais, Resina e progresso até atingir sua meta.',
    accent: '#38bdf8',
    icon: Target,
    targetSelector: '[data-tour="nav-goals"]',
    navigateTo: 'goals'
  },
  {
    id: 'wishes',
    kind: 'spotlight',
    badge: 'Passo 6 de 8 · Gacha',
    title: 'Desejos & Pity',
    description:
      'Importe seu histórico real do jogo para acompanhar seu Pity exato, status de garantido e conquistas 5★.',
    accent: '#c084fc',
    icon: Sparkles,
    targetSelector: '[data-tour="nav-wishes"]',
    navigateTo: 'wishes'
  },
  {
    id: 'exploration',
    kind: 'spotlight',
    badge: 'Passo 7 de 8 · Mapa',
    title: 'Exploração das 8 Nações',
    description:
      'Acompanhe o progresso de todas as regiões de Teyvat — de Mondstadt até Natlan, Nod-Krai e Snezhnaya — com estátuas, oferendas e reputação.',
    accent: '#34d399',
    icon: Compass,
    targetSelector: '[data-tour="nav-exploration"]',
    navigateTo: 'exploration'
  },
  {
    id: 'tools',
    kind: 'spotlight',
    badge: 'Passo 8 de 8 · Atalhos',
    title: 'Busca Ctrl+K & Estúdio RGB',
    description:
      'Use o botão Busca (ou aperte Ctrl+K) de qualquer tela para achar qualquer personagem em 1 segundo, alterne Modo Claro/Noturno no topo e personalize cores no Estúdio RGB!',
    tip: 'Você pode rever este tour quando quiser clicando no ícone "?" no topo.',
    accent: '#fbbf24',
    icon: Palette,
    targetSelector: '[data-tour="header-search"]',
    navigateTo: 'overview'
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
  onSubmitUid,
  onSignIn,
  onSignUp,
  onNavigateTab,
  onOpenThemeStudio
}: OnboardingTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [connectTab, setConnectTab] = useState<'uid' | 'login' | 'signup'>('uid');
  const [uidInput, setUidInput] = useState('');
  const [uidErr, setUidErr] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [connectedNow, setConnectedNow] = useState(false);

  const step = TOUR_STEPS[stepIdx];

  // Reset ao abrir
  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
    setConnectedNow(false);
    setUidErr(null);
  }, [open]);

  // Navega para a aba do passo atual e mede a posição real do elemento alvo (Spotlight)
  useEffect(() => {
    if (!open) return;
    if (step.navigateTo) {
      onNavigateTab(step.navigateTo);
    }

    const measure = () => {
      if (!step.targetSelector) {
        setRect(null);
        return;
      }
      const el = document.querySelector(step.targetSelector) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setRect(null);
        return;
      }
      const pad = 6;
      setRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: r.width + pad * 2,
        height: r.height + pad * 2
      });
    };

    const t = window.setTimeout(measure, 60);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, stepIdx, step.targetSelector, step.navigateTo, onNavigateTab]);

  // Atalhos de teclado (Esc, Setas)
  useEffect(() => {
    if (!open) return;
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

  if (!open) return null;

  const Icon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;
  const progressPct = Math.round(((stepIdx + 1) / TOUR_STEPS.length) * 100);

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

  // Posicionamento inteligente do balão ao lado do elemento iluminado pelo Spotlight
  const getFloatingCardStyle = (): React.CSSProperties | undefined => {
    if (step.kind !== 'spotlight' || !rect || typeof window === 'undefined') {
      return undefined;
    }
    const cardW = 360;
    const cardH = 240;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Se o elemento estiver na barra lateral esquerda, coloca o balão à direita dele
    if (rect.left + rect.width + cardW + 28 < vw) {
      return {
        position: 'fixed',
        left: Math.round(rect.left + rect.width + 18),
        top: Math.round(Math.max(16, Math.min(vh - cardH - 16, rect.top - 12))),
        width: `${cardW}px`
      };
    }
    // Se estiver no topo (header), coloca abaixo alinhado à direita
    return {
      position: 'fixed',
      left: Math.round(Math.max(16, Math.min(vw - cardW - 16, rect.left - cardW / 2 + rect.width / 2))),
      top: Math.round(Math.min(vh - cardH - 16, rect.top + rect.height + 16)),
      width: `${Math.min(cardW, vw - 32)}px`
    };
  };

  const floatingStyle = getFloatingCardStyle();
  const isSpotlightFloating = Boolean(floatingStyle);

  return (
    <div className="fixed inset-0 z-50">
      {/* Fundo escuro: com recorte luminoso (Spotlight) se houver elemento alvo, ou backdrop normal nos passos iniciais */}
      {isSpotlightFloating && rect ? (
        <div
          className="pointer-events-none fixed rounded-2xl border-2 transition-all duration-300"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            borderColor: step.accent,
            boxShadow: `0 0 0 9999px rgba(4, 8, 18, 0.72), 0 0 28px ${step.accent}99`
          }}
        />
      ) : (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          onClick={() => onClose(true)}
        />
      )}

      {/* Camada clicável fora do cartão no modo Spotlight para não travar a tela */}
      {isSpotlightFloating && (
        <div className="fixed inset-0" onClick={() => onClose(true)} />
      )}

      {/* Cartão do Passo Atual */}
      <div
        style={floatingStyle}
        className={
          isSpotlightFloating
            ? 'nexus-glass z-10 overflow-hidden rounded-2xl border border-amber-300/45 shadow-2xl transition-all duration-300'
            : 'fixed left-1/2 top-1/2 z-10 w-[min(92vw,480px)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl border border-amber-300/45 nexus-glass shadow-2xl'
        }
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra de progresso */}
        <div className="h-1 w-full bg-white/10">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${progressPct}%`,
              background: `linear-gradient(90deg, ${step.accent}, #fde68a)`
            }}
          />
        </div>

        <div className={isSpotlightFloating ? 'p-4' : 'p-6'}>
          {/* Cabeçalho */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  borderColor: `${step.accent}66`,
                  backgroundColor: `${step.accent}20`
                }}
              >
                {isFirst ? (
                  <NexusCrest className="h-6 w-6" />
                ) : (
                  <Icon className="h-5 w-5" style={{ color: step.accent }} />
                )}
              </div>
              <div>
                <span
                  className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: step.accent }}
                >
                  {step.badge}
                </span>
                <h2 className="font-display text-base font-extrabold text-white sm:text-lg">
                  {step.title}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onClose(true)}
              aria-label="Fechar tutorial"
              className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Texto curto e objetivo */}
          <p className="mt-3 text-xs leading-relaxed text-slate-200 sm:text-[13px]">
            {step.description}
          </p>

          {step.tip && (
            <div className="mt-2.5 rounded-xl border border-amber-300/25 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
              {step.tip}
            </div>
          )}

          {/* Passo 2: Formulário real de UID ou Login embutido */}
          {step.kind === 'connect' && (
            <div className="mt-4 rounded-2xl border border-emerald-400/30 bg-black/35 p-3.5">
              {hasProfile || connectedNow ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Conta conectada! Clique em Próximo para conhecer cada aba com seus dados.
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
                          placeholder="Seu UID (ex: 600000001)"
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
                      {uidErr && <div className="text-[11px] text-rose-300">{uidErr}</div>}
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

          {/* Passo final: atalho opcional para Aparência */}
          {isLast && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose(true);
                  onOpenThemeStudio();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/10 px-3 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-400/20"
              >
                <Palette className="h-3.5 w-3.5" />
                Abrir Aparência
              </button>
            </div>
          )}

          {/* Rodapé com pontos + navegação (bloqueia avanço no Passo 2 sem conta/UID!) */}
          <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
            <div className="flex items-center gap-1">
              {TOUR_STEPS.map((s, idx) => {
                const blockedDot = !hasProfile && idx > 1;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={blockedDot}
                    onClick={() => {
                      if (!blockedDot) setStepIdx(idx);
                    }}
                    aria-label={`Ir para passo ${idx + 1}`}
                    className="h-1.5 rounded-full transition-all disabled:cursor-not-allowed disabled:opacity-30"
                    style={{
                      width: idx === stepIdx ? '18px' : '6px',
                      backgroundColor:
                        idx === stepIdx ? step.accent : 'rgba(148, 163, 184, 0.35)'
                    }}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              {!isLast && step.kind !== 'connect' && (
                <button
                  type="button"
                  onClick={() => onClose(true)}
                  className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-400 transition hover:text-white"
                >
                  Pular
                </button>
              )}
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-0.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Voltar
                </button>
              )}
              {isLast ? (
                <button
                  type="button"
                  onClick={() => onClose(true)}
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110"
                >
                  Concluir
                </button>
              ) : (
                <button
                  type="button"
                  disabled={step.kind === 'connect' && !hasProfile}
                  onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                  title={
                    step.kind === 'connect' && !hasProfile
                      ? 'Conecte seu UID ou faça login para continuar o tour'
                      : undefined
                  }
                  className="inline-flex items-center gap-0.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/10 disabled:bg-none disabled:text-slate-500"
                >
                  {step.kind === 'connect' && !hasProfile
                    ? 'Conecte para continuar'
                    : isFirst
                      ? 'Começar'
                      : 'Próximo'}
                  {!(step.kind === 'connect' && !hasProfile) && (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
