'use client';

import { useState, type FormEvent } from 'react';
import { KeyRound, Loader2, LogIn, Search, ShieldCheck, UserPlus, X } from 'lucide-react';
import { NexusCrest } from '@/components/NexusCrest';

interface WelcomeAuthModalProps {
  open: boolean;
  onClose: () => void;
  supabaseConfigured: boolean;
  cloudAuthBusy: boolean;
  cloudAuthError: string | null;
  cloudAuthNotice: string | null;
  loadingUid: boolean;
  onSubmitUid: (uid: string) => Promise<void> | void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string) => Promise<void>;
}

export function WelcomeAuthModal({
  open,
  onClose,
  supabaseConfigured,
  cloudAuthBusy,
  cloudAuthError,
  cloudAuthNotice,
  loadingUid,
  onSubmitUid,
  onSignIn,
  onSignUp
}: WelcomeAuthModalProps) {
  const [mode, setMode] = useState<'uid' | 'login' | 'signup'>('uid');
  const [uid, setUid] = useState('');
  const [uidError, setUidError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (!open) return null;

  const handleUidSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = uid.trim();
    if (!/^\d{9,10}$/.test(clean)) {
      setUidError('Informe um UID válido com 9 ou 10 dígitos.');
      return;
    }
    setUidError(null);
    await onSubmitUid(clean);
    onClose();
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (mode === 'signup') {
      await onSignUp(email.trim(), password);
    } else {
      await onSignIn(email.trim(), password);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-6 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="nexus-glass relative w-full max-w-md overflow-hidden rounded-3xl border border-amber-300/40 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela de entrada"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Marca */}
        <div className="mb-5 flex flex-col items-center text-center">
          <NexusCrest className="mb-2.5 h-12 w-12" />
          <h2 className="font-display text-xl font-extrabold tracking-wide text-white">
            Entrar no Teyvat Nexus
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Digite seu UID público para começar na hora ou entre na sua conta na nuvem.
          </p>
        </div>

        {/* Seletor de Modo */}
        <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-black/30 p-1">
          <button
            type="button"
            onClick={() => setMode('uid')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              mode === 'uid'
                ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            UID
          </button>
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              mode === 'login'
                ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              mode === 'signup'
                ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Criar Conta
          </button>
        </div>

        {mode === 'uid' ? (
          <form onSubmit={handleUidSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                Seu UID de Genshin Impact
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                placeholder="Ex: 600000001"
                autoFocus
                className="w-full rounded-xl border border-white/15 bg-black/45 px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] text-slate-400">
                Busca sua vitrine pública (até 12 personagens com artefatos e armas) via Enka.Network.
              </p>
            </div>

            {uidError && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {uidError}
              </div>
            )}

            <button
              type="submit"
              disabled={loadingUid}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 disabled:opacity-60"
            >
              {loadingUid ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Carregando vitrine...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Carregar Personagens pelo UID
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {!supabaseConfigured && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                Autenticação na nuvem não configurada neste ambiente. Use a aba UID.
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                E-mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                required
                className="w-full rounded-xl border border-white/15 bg-black/45 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Senha
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                className="w-full rounded-xl border border-white/15 bg-black/45 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
              />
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

            <button
              type="submit"
              disabled={cloudAuthBusy || !supabaseConfigured}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:opacity-60"
            >
              {cloudAuthBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Conectando...
                </>
              ) : mode === 'signup' ? (
                <>
                  <UserPlus className="h-4 w-4" />
                  Criar Conta na Nuvem
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  Entrar na Minha Conta
                </>
              )}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Sincroniza elenco completo, HoYoLAB, metas e desejos.
            </div>
          </form>
        )}

        <div className="mt-4 border-t border-white/10 pt-3 text-center">
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-medium text-slate-400 transition hover:text-white"
          >
            Explorar sem conectar por enquanto
          </button>
        </div>
      </div>
    </div>
  );
}
