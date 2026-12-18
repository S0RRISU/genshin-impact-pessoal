'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { FileJson, KeyRound, Search, X } from 'lucide-react';
import { parseEnkaPayload } from '@/lib/enka-parser';
import { supabase } from '@/lib/supabase';
import type { PlayerProfile } from '@/types/nexus';

interface SyncModalProps {
  open: boolean;
  initialMode: 'uid' | 'cookies' | 'json';
  currentProfile?: PlayerProfile | null;
  onClose: () => void;
  onProfileLoaded: (profile: PlayerProfile, message: string) => void;
}

export function SyncModal({
  open,
  initialMode,
  currentProfile,
  onClose,
  onProfileLoaded
}: SyncModalProps) {
  const [mode, setMode] = useState<'uid' | 'cookies' | 'json'>(initialMode);
  const [editingUid, setEditingUid] = useState(false);
  const [editingCookies, setEditingCookies] = useState(false);
  const [uid, setUid] = useState('');
  const [ltuid, setLtuid] = useState('');
  const [ltoken, setLtoken] = useState('');
  const [cookieToken, setCookieToken] = useState('');
  const [rawJson, setRawJson] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setEditingUid(false);
      setEditingCookies(false);
      setError('');
    }
  }, [open, initialMode]);

  if (!open) return null;

  const handleUidSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`/api/uid?uid=${encodeURIComponent(uid.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao buscar UID.');
      onProfileLoaded(data as PlayerProfile, `Perfil ${data.nickname} sincronizado!`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao consultar UID.');
    } finally {
      setLoading(false);
    }
  };

  const handleCookiesSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const sessionRes = supabase ? await supabase.auth.getSession() : null;
      const accessToken = sessionRes?.data?.session?.access_token;

      if (accessToken) {
        const res = await fetch('/api/hoyolab-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`
          },
          body: JSON.stringify({ action: 'save', uid, ltuid, ltoken, cookieToken })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Falha na conexão por cookies.');
        const msg = data.saved
          ? `Conta ${data.profile.nickname} sincronizada (${data.profile.characters.length} personagens com builds) e cookies salvos criptografados na sua conta!`
          : `Conta ${data.profile.nickname} sincronizada (${data.profile.characters.length} personagens com builds)!`;
        onProfileLoaded(data.profile as PlayerProfile, msg);
        onClose();
        return;
      }

      const res = await fetch('/api/hoyolab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, ltuid, ltoken, cookieToken })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha na conexão por cookies.');
      onProfileLoaded(
        data as PlayerProfile,
        `Conta ${data.nickname} sincronizada (${data.characters.length} personagens com builds)! Entre na aba Conta para salvar criptografado.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro na sincronização.');
    } finally {
      setLoading(false);
    }
  };

  const handleJsonSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const parsed = JSON.parse(rawJson);
      const profile = parseEnkaPayload(parsed, uid || 'Importado', 'json');
      onProfileLoaded(profile, `JSON de ${profile.nickname} importado!`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'JSON inválido.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="nexus-glass w-full max-w-lg rounded-2xl border border-white/15 p-5">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Conectar sua Conta do Jogo
            </h2>
            <p className="text-xs text-slate-400">
              Escolha a forma mais simples para carregar seus personagens
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('uid');
              setError('');
            }}
            className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-[11px] font-semibold transition ${
              mode === 'uid'
                ? 'border-amber-400 bg-amber-500/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Meu UID
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('cookies');
              setError('');
            }}
            className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-[11px] font-semibold transition ${
              mode === 'cookies'
                ? 'border-emerald-400 bg-emerald-500/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            HoYoLAB
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('json');
              setError('');
            }}
            className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-[11px] font-semibold transition ${
              mode === 'json'
                ? 'border-sky-400 bg-sky-500/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            <FileJson className="h-3.5 w-3.5" />
            JSON / Paimon
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {mode === 'uid' && (
          currentProfile && !editingUid ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3.5 text-emerald-100">
                <div className="font-bold text-emerald-300">
                  ✓ Você já vinculou seu UID!
                </div>
                <p className="mt-1 text-[11px] text-emerald-100/90">
                  Conta ativa: <strong>{currentProfile.nickname}</strong> · UID{' '}
                  <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono">
                    {currentProfile.uid}
                  </code>{' '}
                  ({currentProfile.characters.length} personagens carregados).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUid(true)}
                className="w-full rounded-xl border border-amber-300/45 bg-amber-500/15 py-2.5 font-bold text-amber-200 transition hover:bg-amber-500/25"
              >
                Trocar UID vinculado
              </button>
            </div>
          ) : (
            <form onSubmit={handleUidSubmit} className="space-y-3 text-xs">
              <div className="rounded-xl border border-amber-300/25 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100">
                <strong className="block text-amber-200">Onde encontro meu UID?</strong>
                Abra o Genshin Impact e olhe o número de <strong>9 dígitos no canto inferior direito da tela</strong> (ou no menu da Paimon, logo abaixo do seu nome).
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-200">
                  Digite o UID da sua conta
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={uid}
                  onChange={(e) => setUid(e.target.value)}
                  placeholder="Ex: 600000001"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Carrega automaticamente os personagens exibidos na vitrine do seu perfil no jogo (até 12 personagens com artefatos e armas).
              </p>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 py-2.5 font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
              >
                {loading ? 'Buscando sua conta...' : 'Carregar meus Personagens'}
              </button>
            </form>
          )
        )}

        {mode === 'cookies' && (
          currentProfile?.source === 'cookies' && !editingCookies ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3.5 text-emerald-100">
                <div className="font-bold text-emerald-300">
                  ✓ Seus cookies da HoYoLAB já estão conectados!
                </div>
                <p className="mt-1 text-[11px] text-emerald-100/90">
                  Não precisa colar novamente — sua conta <strong>{currentProfile.nickname}</strong> já sincroniza elenco completo ({currentProfile.characters.length} personagens), Resina e Exploração automaticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCookies(true)}
                className="w-full rounded-xl border border-amber-300/45 bg-amber-500/15 py-2.5 font-bold text-amber-200 transition hover:bg-amber-500/25"
              >
                Trocar / Atualizar Cookies da HoYoLAB
              </button>
            </div>
          ) : (
            <form onSubmit={handleCookiesSubmit} className="space-y-3 text-xs">
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-[11px] leading-relaxed text-emerald-100">
              <strong className="mb-1 block text-emerald-200">
                Como pegar os cookies da HoYoLAB (opcional — libera todo o elenco e Resina):
              </strong>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                No PC:
              </p>
              <ol className="mb-2 list-inside list-decimal space-y-0.5 text-emerald-100/90">
                <li>Entre em <strong>hoyolab.com</strong> logado na sua conta.</li>
                <li>Aperte <strong>F12</strong> → aba <strong>Aplicativo (Application)</strong> → <strong>Cookies</strong>.</li>
                <li>Copie os valores de <code>ltuid_v2</code> e <code>ltoken_v2</code> e cole abaixo.</li>
              </ol>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                No Celular (Mobile):
              </p>
              <p className="text-emerald-100/90">
                No navegador do celular não existe F12: abra <strong>hoyolab.com</strong> logado, toque na barra de endereço, digite{' '}
                <code className="rounded bg-black/40 px-1 py-0.5">javascript:alert(document.cookie)</code>{' '}
                (digitando <code>javascript:</code> manualmente) para copiar <code>ltuid_v2</code> e <code>ltoken_v2</code> — ou conecte 1 vez pelo PC na sua conta da nuvem para sincronizar automático no celular!
              </p>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-200">UID da Conta</label>
              <input
                type="text"
                inputMode="numeric"
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                placeholder="Ex: 600000001"
                required
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-slate-300">ltuid_v2</label>
                <input
                  type="text"
                  value={ltuid}
                  onChange={(e) => setLtuid(e.target.value)}
                  placeholder="Cole o ltuid_v2"
                  required
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-300">ltoken_v2</label>
                <input
                  type="password"
                  value={ltoken}
                  onChange={(e) => setLtoken(e.target.value)}
                  placeholder="Cole o ltoken_v2"
                  required
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-white"
                />
              </div>
            </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-emerald-400 py-2.5 font-extrabold text-slate-950 transition hover:bg-emerald-300 disabled:opacity-50"
              >
                {loading ? 'Sincronizando conta...' : 'Sincronizar Conta Completa'}
              </button>
            </form>
          )
        )}

        {mode === 'json' && (
          <form onSubmit={handleJsonSubmit} className="space-y-3 text-xs">
            <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 text-[11px] leading-relaxed text-sky-100">
              <strong className="mb-1 block text-sky-200">
                Para que serve o JSON (Paimon.moe / Enka)?
              </strong>
              Permite importar seus dados salvos offline (exportados do <strong>Paimon.moe</strong> ou da vitrine Enka) sem depender de login. Basta copiar o texto JSON e colar abaixo!
            </div>
            <textarea
              rows={5}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              placeholder='Cole aqui o conteúdo JSON exportado...'
              required
              className="w-full rounded-xl border border-white/15 bg-black/40 p-3 font-mono text-[11px] text-white"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-sky-400 py-2.5 font-extrabold text-slate-950 transition hover:bg-sky-300"
            >
              Importar Dados JSON
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
