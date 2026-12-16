'use client';

import { useState, type FormEvent } from 'react';
import { FileJson, KeyRound, Search, X } from 'lucide-react';
import { parseEnkaPayload } from '@/lib/enka-parser';
import { supabase } from '@/lib/supabase';
import type { PlayerProfile } from '@/types/nexus';

interface SyncModalProps {
  open: boolean;
  initialMode: 'uid' | 'cookies' | 'json';
  onClose: () => void;
  onProfileLoaded: (profile: PlayerProfile, message: string) => void;
}

export function SyncModal({
  open,
  initialMode,
  onClose,
  onProfileLoaded
}: SyncModalProps) {
  const [mode, setMode] = useState<'uid' | 'cookies' | 'json'>(initialMode);
  const [uid, setUid] = useState('657606608');
  const [ltuid, setLtuid] = useState('');
  const [ltoken, setLtoken] = useState('');
  const [cookieToken, setCookieToken] = useState('');
  const [rawJson, setRawJson] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
              Central de Sincronização
            </h2>
            <p className="text-xs text-slate-400">
              UID público, cookies HoYoLAB (criptografados na sua conta) ou JSON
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

        <div className="mb-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setMode('uid');
              setError('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
              mode === 'uid'
                ? 'border-sky-400 bg-sky-500/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            UID Público
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('cookies');
              setError('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
              mode === 'cookies'
                ? 'border-amber-400 bg-amber-500/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            Cookies
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('json');
              setError('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
              mode === 'json'
                ? 'border-emerald-400 bg-emerald-500/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            <FileJson className="h-3.5 w-3.5" />
            Colar JSON
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {mode === 'uid' && (
          <form onSubmit={handleUidSubmit} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block text-slate-300">
                UID do Jogador (9 ou 10 dígitos)
              </label>
              <input
                type="text"
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                placeholder="Ex: 657606608"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
            <p className="text-[11px] text-slate-400">
              Busca em tempo real os personagens expostos na vitrine pública do seu UID.
            </p>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-sky-500 py-2.5 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              {loading ? 'Consultando servidores...' : 'Carregar Vitrine por UID'}
            </button>
          </form>
        )}

        {mode === 'cookies' && (
          <form onSubmit={handleCookiesSubmit} className="space-y-3 text-xs">
            <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-100">
              Se você estiver logado na aba <strong>Conta</strong>, seus cookies são salvos{' '}
              <strong>criptografados (AES-256)</strong> na sua conta na nuvem para sincronizar automaticamente em qualquer dispositivo (todos os personagens, builds, exploração e Resina).
            </p>
            <div>
              <label className="mb-1 block text-slate-300">UID da Conta</label>
              <input
                type="text"
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                required
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-slate-300">ltuid / ltuid_v2</label>
                <input
                  type="text"
                  value={ltuid}
                  onChange={(e) => setLtuid(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-300">ltoken / ltoken_v2</label>
                <input
                  type="password"
                  value={ltoken}
                  onChange={(e) => setLtoken(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-slate-300">
                cookie_token_v2 (opcional)
              </label>
              <input
                type="password"
                value={cookieToken}
                onChange={(e) => setCookieToken(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-white"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-amber-400 py-2.5 font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {loading ? 'Sincronizando conta...' : 'Sincronizar Conta Completa'}
            </button>
          </form>
        )}

        {mode === 'json' && (
          <form onSubmit={handleJsonSubmit} className="space-y-3 text-xs">
            <label className="block text-slate-300">
              Cole o JSON exportado da vitrine para carregar os artefatos e atributos offline:
            </label>
            <textarea
              rows={6}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              placeholder='{"playerInfo": {...}, "avatarInfoList": [...]}'
              required
              className="w-full rounded-xl border border-white/15 bg-black/40 p-3 font-mono text-[11px] text-white"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-400 py-2.5 font-semibold text-slate-950 transition hover:bg-emerald-300"
            >
              Importar Dados JSON
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
