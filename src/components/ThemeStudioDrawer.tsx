'use client';

import type { ChangeEvent } from 'react';
import { Moon, Palette, RotateCcw, Sparkles, Sun, X } from 'lucide-react';
import { THEME_PRESETS } from '@/lib/demo-data';
import type { CharacterBuild, ElementType, ThemeConfig } from '@/types/nexus';

interface ThemeStudioDrawerProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeConfig;
  onChangeTheme: (next: ThemeConfig) => void;
  onResetTheme: () => void;
  activeCharacter?: CharacterBuild | null;
}

const ELEMENT_OPTIONS: Array<{ key: 'auto' | ElementType; label: string }> = [
  { key: 'auto', label: 'Automático' },
  { key: 'Pyro', label: 'Pyro' },
  { key: 'Hydro', label: 'Hydro' },
  { key: 'Cryo', label: 'Cryo' },
  { key: 'Electro', label: 'Electro' },
  { key: 'Anemo', label: 'Anemo' },
  { key: 'Geo', label: 'Geo' },
  { key: 'Dendro', label: 'Dendro' }
];

export function ThemeStudioDrawer({
  open,
  onClose,
  theme,
  onChangeTheme,
  onResetTheme
}: ThemeStudioDrawerProps) {
  if (!open) return null;

  const isLight = theme.colorMode === 'light';
  const animationsOn = theme.ambientEffect !== 'off';

  const handleWallpaperUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) onChangeTheme({ ...theme, wallpaperUrl: result });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-sm flex-col border-l border-white/10 bg-[#080c14]/95 shadow-2xl backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho limpo */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Palette className="h-4 w-4 text-amber-300" />
            <h2 className="font-display text-base font-bold text-white">Aparência</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onResetTheme}
              title="Restaurar padrão"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Conteúdo enxuto e direto */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* 1. Modo Claro / Noturno */}
          <section>
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Modo de Cor
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeTheme({ ...theme, colorMode: 'dark' })}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition ${
                  !isLight
                    ? 'border-amber-300/60 bg-amber-400/15 text-amber-100'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Noturno
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme({ ...theme, colorMode: 'light' })}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition ${
                  isLight
                    ? 'border-amber-300/60 bg-amber-400/15 text-amber-100'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Claro
              </button>
            </div>
          </section>

          {/* 2. Estilo Visual com Mini Pré-visualização Real */}
          <section>
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Estilo Visual
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const active = theme.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onChangeTheme({
                        ...theme,
                        presetId: preset.id,
                        styleId: preset.styleId,
                        accentHex: preset.accentHex,
                        borderHex: preset.borderHex
                      })
                    }
                    className={`group flex flex-col overflow-hidden rounded-xl border text-left transition ${
                      active
                        ? 'border-amber-300/75 bg-white/10 text-white ring-1 ring-amber-300/40'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:bg-white/[0.06]'
                    }`}
                  >
                    {/* Mini prévia visual do tema */}
                    <div
                      className="relative h-14 w-full overflow-hidden p-2"
                      style={{
                        background: isLight
                          ? `linear-gradient(135deg, #faf6ee 0%, #f1eadc 65%, ${preset.accentHex}28 100%)`
                          : `linear-gradient(135deg, #060913 0%, #0d1526 65%, ${preset.accentHex}33 100%)`
                      }}
                    >
                      {/* Mini barra de navegação */}
                      <div className="mb-1.5 flex items-center justify-between">
                        <span
                          className="h-1.5 w-6 rounded-full"
                          style={{ background: preset.accentHex }}
                        />
                        <span className="flex gap-0.5">
                          <span className="h-1.5 w-2.5 rounded-full bg-white/20" />
                          <span className="h-1.5 w-2.5 rounded-full bg-white/20" />
                        </span>
                      </div>
                      {/* Mini card + botão */}
                      <div
                        className="flex items-center justify-between rounded-md border p-1.5"
                        style={{
                          borderColor: `${preset.borderHex}55`,
                          backgroundColor: isLight ? 'rgba(255,255,255,0.72)' : 'rgba(6,9,19,0.62)'
                        }}
                      >
                        <div className="space-y-1">
                          <div
                            className="h-1.5 w-10 rounded-full"
                            style={{ background: isLight ? '#1c1917' : '#f8fafc', opacity: 0.75 }}
                          />
                          <div
                            className="h-1 w-7 rounded-full"
                            style={{ background: preset.accentHex, opacity: 0.85 }}
                          />
                        </div>
                        <span
                          className="h-3 w-5 rounded-full"
                          style={{
                            background: preset.accentHex,
                            boxShadow: '0 2px 0 rgba(0,0,0,0.28)'
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 px-2.5 py-2">
                      <span className="truncate text-[11px] font-semibold">{preset.name}</span>
                      {active && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: preset.accentHex }}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Fundo Elemental Interativo */}
          <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span className="text-xs font-semibold text-white">Fundo Elemental</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangeTheme({
                    ...theme,
                    ambientEffect: animationsOn ? 'off' : 'element'
                  })
                }
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  animationsOn
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-white/10 text-slate-400'
                }`}
              >
                {animationsOn ? 'Ativo' : 'Desativado'}
              </button>
            </div>

            {animationsOn && (
              <>
                <div>
                  <div className="mb-1.5 text-[11px] text-slate-400">Elemento do Fundo</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {ELEMENT_OPTIONS.map((el) => {
                      const active = (theme.lockedElement || 'auto') === el.key;
                      return (
                        <button
                          key={el.key}
                          type="button"
                          onClick={() =>
                            onChangeTheme({ ...theme, lockedElement: el.key })
                          }
                          className={`rounded-lg border py-1.5 text-[10px] font-semibold transition ${
                            active
                              ? 'border-amber-300/60 bg-amber-400/15 text-amber-100'
                              : 'border-white/10 bg-black/25 text-slate-400 hover:text-white'
                          }`}
                        >
                          {el.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Intensidade</span>
                    <span className="font-mono font-bold text-amber-200">
                      {Math.round((theme.animationIntensity ?? 0.75) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.3}
                    step={0.05}
                    value={theme.animationIntensity ?? 0.75}
                    onChange={(e) =>
                      onChangeTheme({
                        ...theme,
                        animationIntensity: Number(e.target.value)
                      })
                    }
                    className="w-full accent-amber-300"
                  />
                </div>
              </>
            )}
          </section>

          {/* 4. Papel de Parede (Opcional) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Papel de Parede
              </span>
              {theme.wallpaperUrl && (
                <button
                  type="button"
                  onClick={() => onChangeTheme({ ...theme, wallpaperUrl: '' })}
                  className="text-[11px] font-semibold text-rose-300 hover:underline"
                >
                  Remover
                </button>
              )}
            </div>
            <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:border-amber-300/40 hover:text-white">
              Escolher imagem do dispositivo
              <input
                type="file"
                accept="image/*"
                onChange={handleWallpaperUpload}
                className="hidden"
              />
            </label>
          </section>
        </div>
      </aside>
    </div>
  );
}
