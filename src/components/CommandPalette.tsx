'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Compass,
  Home,
  Moon,
  Palette,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  UserSquare2,
  X
} from 'lucide-react';
import { ElementIcon } from '@/components/ElementIcon';
import { ELEMENT_THEME } from '@/lib/assets';
import type { CharacterBuild, MainTab } from '@/types/nexus';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  characters: CharacterBuild[];
  isLightMode: boolean;
  onSelectCharacter: (charId: string) => void;
  onNavigateTab: (tab: MainTab) => void;
  onToggleThemeMode: () => void;
  onOpenThemeStudio: () => void;
  onOpenSync: () => void;
}

const TAB_ACTIONS: Array<{
  tab: MainTab;
  label: string;
  desc: string;
  icon: typeof Home;
}> = [
  { tab: 'overview', label: 'Visão Geral', desc: 'Resumo da conta, resina e regiões', icon: Home },
  { tab: 'showcase', label: 'Personagens', desc: 'Galeria interativa e fichas panorâmicas', icon: UserSquare2 },
  { tab: 'rankings', label: 'Builds Ideais', desc: 'Ranking SS, CV/RV e diagnóstico de build', icon: Award },
  { tab: 'goals', label: 'Metas & Planos', desc: 'Pré-farm, sugestões e calculadora de resina', icon: Target },
  { tab: 'wishes', label: 'Desejos & Pity', desc: 'Curva de probabilidade 5★ e planejador de gemas', icon: Sparkles },
  { tab: 'exploration', label: 'Exploração', desc: 'Progresso das 8 nações e oferendas', icon: Compass },
  { tab: 'account', label: 'Conta & Nuvem', desc: 'UID, HoYoLAB, Supabase e backup', icon: Settings }
];

export function CommandPalette({
  open,
  onClose,
  characters,
  isLightMode,
  onSelectCharacter,
  onNavigateTab,
  onToggleThemeMode,
  onOpenThemeStudio,
  onOpenSync
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const id = setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const matchedChars = useMemo(() => {
    const list = q
      ? characters.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.element.toLowerCase().includes(q) ||
            c.region.toLowerCase().includes(q) ||
            c.weapon.name.toLowerCase().includes(q)
        )
      : characters;
    return list.slice(0, 8);
  }, [characters, q]);

  const matchedTabs = useMemo(() => {
    if (!q) return TAB_ACTIONS;
    return TAB_ACTIONS.filter(
      (t) => t.label.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q)
    );
  }, [q]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-16 backdrop-blur-sm sm:pt-24"
      onClick={onClose}
    >
      <div
        className="nexus-glass w-full max-w-xl overflow-hidden rounded-2xl border border-amber-300/35 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-amber-300" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar personagem, elemento, arma ou aba... (ex: Mavuika, Pyro, Desejos)"
            className="w-full !border-0 !bg-transparent text-sm text-white outline-none placeholder:text-slate-400"
          />
          <kbd className="hidden rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[62vh] space-y-4 overflow-y-auto p-3.5">
          {/* Personagens */}
          {matchedChars.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                <span>Personagens da Conta</span>
                <span>{matchedChars.length} exibidos</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {matchedChars.map((ch) => {
                  const el = ELEMENT_THEME[ch.element];
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        onSelectCharacter(ch.id);
                        onClose();
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2 text-left transition hover:border-amber-300/50 hover:bg-white/10"
                    >
                      <img
                        src={ch.avatarUrl}
                        alt={ch.name}
                        className="h-9 w-9 shrink-0 rounded-full border object-cover"
                        style={{ borderColor: el.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white">
                            {ch.name}
                          </span>
                          <ElementIcon
                            element={ch.element}
                            className="h-3 w-3 shrink-0"
                            color={el.color}
                          />
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          Nv.{ch.level} · C{ch.constellation} · {ch.weapon.name}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Navegação rápida */}
          {matchedTabs.length > 0 && (
            <div>
              <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                Ir para Aba
              </div>
              <div className="space-y-1">
                {matchedTabs.map(({ tab, label, desc, icon: Icon }) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      onNavigateTab(tab);
                      onClose();
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-amber-300" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white">{label}</div>
                      <div className="truncate text-[11px] text-slate-400">{desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Ações rápidas */}
          <div>
            <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              Ações Rápidas 2.0
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  onToggleThemeMode();
                  onClose();
                }}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs font-semibold text-white transition hover:border-amber-300/50"
              >
                {isLightMode ? (
                  <Moon className="h-3.5 w-3.5 text-sky-400" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                )}
                {isLightMode ? 'Modo Noturno' : 'Modo Claro'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenThemeStudio();
                  onClose();
                }}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs font-semibold text-white transition hover:border-amber-300/50"
              >
                <Palette className="h-3.5 w-3.5 text-amber-300" />
                Estúdio RGB
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenSync();
                  onClose();
                }}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs font-semibold text-white transition hover:border-amber-300/50"
              >
                <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
                Sincronizar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
