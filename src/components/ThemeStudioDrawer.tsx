'use client';

import { useState, type ChangeEvent } from 'react';
import { Film, ImagePlus, Palette, RotateCcw, Sparkles, X } from 'lucide-react';
import { THEME_PRESETS } from '@/lib/demo-data';
import type { CharacterBuild, CustomPhotoConfig, ThemeConfig } from '@/types/nexus';

interface ThemeStudioDrawerProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeConfig;
  onChangeTheme: (next: ThemeConfig) => void;
  onResetTheme: () => void;
  activeCharacter: CharacterBuild | null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hslToHex(h: number, s = 88, l = 60): string {
  const sat = s / 100;
  const light = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) =>
    light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

export function ThemeStudioDrawer({
  open,
  onClose,
  theme,
  onChangeTheme,
  onResetTheme,
  activeCharacter
}: ThemeStudioDrawerProps) {
  const [colorTarget, setColorTarget] = useState<'accentHex' | 'borderHex'>('accentHex');
  const [hue, setHue] = useState(42);

  if (!open) return null;

  const currentHex = theme[colorTarget];
  const rgb = hexToRgb(currentHex);

  const updateRgbChannel = (channel: 'r' | 'g' | 'b', val: number) => {
    const nextRgb = { ...rgb, [channel]: val };
    const nextHex = rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b);
    onChangeTheme({
      ...theme,
      presetId: 'custom',
      [colorTarget]: nextHex
    });
  };

  const handleHueChange = (nextHue: number) => {
    setHue(nextHue);
    const nextHex = hslToHex(nextHue);
    onChangeTheme({
      ...theme,
      presetId: 'custom',
      [colorTarget]: nextHex
    });
  };

  const handleFileUpload = (
    e: ChangeEvent<HTMLInputElement>,
    kind: 'wallpaper' | 'character' | 'ultimate'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      if (kind === 'wallpaper') {
        onChangeTheme({ ...theme, wallpaperUrl: result });
      } else if (kind === 'ultimate' && activeCharacter) {
        onChangeTheme({
          ...theme,
          customUltimates: {
            ...(theme.customUltimates || {}),
            [activeCharacter.id]: result
          }
        });
      } else if (activeCharacter) {
        const existing = theme.customPhotos[activeCharacter.id] || {
          url: result,
          zoom: 1,
          offsetX: 50,
          offsetY: 20
        };
        onChangeTheme({
          ...theme,
          customPhotos: {
            ...theme.customPhotos,
            [activeCharacter.id]: { ...existing, url: result }
          }
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const activePhoto: CustomPhotoConfig | undefined = activeCharacter
    ? theme.customPhotos[activeCharacter.id]
    : undefined;
  const activeUltimateUrl = activeCharacter
    ? theme.customUltimates?.[activeCharacter.id] || ''
    : '';

  const updateCharPhoto = (patch: Partial<CustomPhotoConfig>) => {
    if (!activeCharacter) return;
    const current = activePhoto || {
      url: activeCharacter.splashUrl,
      zoom: 1,
      offsetX: 50,
      offsetY: 20
    };
    onChangeTheme({
      ...theme,
      customPhotos: {
        ...theme.customPhotos,
        [activeCharacter.id]: { ...current, ...patch }
      }
    });
  };

  const clearCharPhoto = () => {
    if (!activeCharacter) return;
    const nextMap = { ...theme.customPhotos };
    delete nextMap[activeCharacter.id];
    onChangeTheme({ ...theme, customPhotos: nextMap });
  };

  const updateCharUltimate = (url: string) => {
    if (!activeCharacter) return;
    const nextMap = { ...(theme.customUltimates || {}) };
    if (!url.trim()) {
      delete nextMap[activeCharacter.id];
    } else {
      nextMap[activeCharacter.id] = url.trim();
    }
    onChangeTheme({ ...theme, customUltimates: nextMap });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        className="nexus-glass h-full w-full max-w-md overflow-y-auto border-l border-white/15 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5" style={{ color: 'var(--nx-accent)' }} />
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Estúdio de Estilos &amp; Temas
              </h2>
              <p className="text-xs text-slate-400">
                Troque o estilo completo do site (tipografia, formas, superfícies e cores)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Fechar Estúdio de Temas"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 6 Temas Arquitetônicos (mudam o estilo completo do site!) */}
        <section className="mb-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Temas Completos (Estilo + Geometria + Fonte)
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            {THEME_PRESETS.map((preset) => {
              const selected =
                theme.styleId === preset.styleId && theme.presetId === preset.id;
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
                      borderHex: preset.borderHex,
                      glassOpacity: preset.glassOpacity,
                      blurPx: preset.blurPx
                    })
                  }
                  className={`flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition ${
                    selected
                      ? 'border-amber-300 bg-amber-400/15 shadow-md'
                      : 'border-white/10 bg-white/5 hover:border-white/30'
                  }`}
                >
                  <div className="relative h-7 w-full overflow-hidden rounded-lg border border-white/15">
                    <span
                      className="block h-full w-full"
                      style={{ background: preset.previewGradient }}
                    />
                    <span
                      className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full border border-white/60"
                      style={{ backgroundColor: preset.accentHex }}
                    />
                  </div>
                  <span className="line-clamp-1 text-xs font-bold text-white">
                    {preset.name}
                  </span>
                  <span className="line-clamp-1 text-[10px] text-slate-400">
                    {preset.tagline}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Seletor RGB */}
        <section className="mb-5 rounded-xl border border-white/10 bg-black/25 p-3.5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Ajuste Fino RGB
            </h3>
            <div className="flex gap-1 rounded-lg bg-white/5 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setColorTarget('accentHex')}
                className={`rounded-md px-2 py-1 ${
                  colorTarget === 'accentHex'
                    ? 'bg-white/15 font-semibold text-white'
                    : 'text-slate-400'
                }`}
              >
                Destaque
              </button>
              <button
                type="button"
                onClick={() => setColorTarget('borderHex')}
                className={`rounded-md px-2 py-1 ${
                  colorTarget === 'borderHex'
                    ? 'bg-white/15 font-semibold text-white'
                    : 'text-slate-400'
                }`}
              >
                Bordas/Traços
              </button>
            </div>
          </div>

          <label className="mb-1 block text-[11px] text-slate-400">
            Espectro de Cor
          </label>
          <input
            type="range"
            min={0}
            max={360}
            value={hue}
            onChange={(e) => handleHueChange(Number(e.target.value))}
            className="mb-3 h-3 w-full cursor-pointer appearance-none rounded-full"
            style={{
              background:
                'linear-gradient(90deg, #ff3b30, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff2d55, #ff3b30)'
            }}
          />

          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-4 font-mono text-rose-400">R</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb.r}
                onChange={(e) => updateRgbChannel('r', Number(e.target.value))}
                className="flex-1 accent-rose-500"
              />
              <span className="w-8 text-right font-mono text-slate-300">{rgb.r}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 font-mono text-emerald-400">G</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb.g}
                onChange={(e) => updateRgbChannel('g', Number(e.target.value))}
                className="flex-1 accent-emerald-500"
              />
              <span className="w-8 text-right font-mono text-slate-300">{rgb.g}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 font-mono text-sky-400">B</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb.b}
                onChange={(e) => updateRgbChannel('b', Number(e.target.value))}
                className="flex-1 accent-sky-500"
              />
              <span className="w-8 text-right font-mono text-slate-300">{rgb.b}</span>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <input
              type="color"
              value={currentHex}
              onChange={(e) =>
                onChangeTheme({
                  ...theme,
                  presetId: 'custom',
                  [colorTarget]: e.target.value
                })
              }
              className="h-8 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
            />
            <input
              type="text"
              value={currentHex}
              onChange={(e) =>
                onChangeTheme({
                  ...theme,
                  presetId: 'custom',
                  [colorTarget]: e.target.value
                })
              }
              className="flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 font-mono text-xs text-white"
              placeholder="#f1c775"
            />
          </div>
        </section>

        {/* Vidro e Papel de Parede */}
        <section className="mb-5 space-y-3 rounded-xl border border-white/10 bg-black/25 p-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Superfície &amp; Papel de Parede
          </h3>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between text-slate-400">
                <span>Opacidade</span>
                <span className="font-mono">{Math.round(theme.glassOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.45}
                max={0.95}
                step={0.02}
                value={theme.glassOpacity}
                onChange={(e) =>
                  onChangeTheme({ ...theme, glassOpacity: Number(e.target.value) })
                }
                className="w-full accent-amber-400"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-slate-400">
                <span>Desfoque</span>
                <span className="font-mono">{theme.blurPx}px</span>
              </div>
              <input
                type="range"
                min={4}
                max={24}
                step={1}
                value={theme.blurPx}
                onChange={(e) =>
                  onChangeTheme({ ...theme, blurPx: Number(e.target.value) })
                }
                className="w-full accent-amber-400"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              URL do Papel de Parede (vazio = cenário da região)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={theme.wallpaperUrl.startsWith('data:') ? '' : theme.wallpaperUrl}
                onChange={(e) =>
                  onChangeTheme({ ...theme, wallpaperUrl: e.target.value })
                }
                placeholder="https://... (vazio = cenário regional vivo)"
                className="flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
              />
              <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15">
                <ImagePlus className="h-3.5 w-3.5" />
                Arquivo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, 'wallpaper')}
                />
              </label>
            </div>
          </div>

          {theme.wallpaperUrl && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Escurecer fundo:</span>
              <input
                type="range"
                min={0.1}
                max={0.85}
                step={0.05}
                value={theme.wallpaperDim}
                onChange={(e) =>
                  onChangeTheme({ ...theme, wallpaperDim: Number(e.target.value) })
                }
                className="w-36 accent-amber-400"
              />
              <button
                type="button"
                onClick={() => onChangeTheme({ ...theme, wallpaperUrl: '' })}
                className="text-rose-300 hover:underline"
              >
                Remover
              </button>
            </div>
          )}
        </section>

        {/* Foto + Ultimate Cutscene do Personagem Ativo */}
        {activeCharacter && (
          <section className="mb-5 space-y-3 rounded-xl border border-white/10 bg-black/25 p-3.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Mídia de {activeCharacter.name}
              </h3>
              {activePhoto && (
                <button
                  type="button"
                  onClick={clearCharPhoto}
                  className="text-xs text-amber-300 hover:underline"
                >
                  Restaurar foto
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={activePhoto?.url.startsWith('data:') ? '' : activePhoto?.url || ''}
                onChange={(e) => updateCharPhoto({ url: e.target.value })}
                placeholder="URL de arte personalizada..."
                className="flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
              />
              <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25">
                <ImagePlus className="h-3.5 w-3.5" />
                Foto
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, 'character')}
                />
              </label>
            </div>

            {activeCharacter.rarity === 5 && (
              <div className="border-t border-white/10 pt-2.5">
                <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-amber-200">
                  <Film className="h-3.5 w-3.5" />
                  GIF/Vídeo da Ultimate no Hover (5★)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={activeUltimateUrl.startsWith('data:') ? '' : activeUltimateUrl}
                    onChange={(e) => updateCharUltimate(e.target.value)}
                    placeholder="Automático da Wiki (ou cole URL .gif/.mp4)"
                    className="flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
                  />
                  <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25">
                    <Film className="h-3.5 w-3.5" />
                    GIF
                    <input
                      type="file"
                      accept="image/gif,image/webp,video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, 'ultimate')}
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400">
              <div>
                <span>Zoom ({(activePhoto?.zoom || 1).toFixed(2)}×)</span>
                <input
                  type="range"
                  min={0.85}
                  max={2.0}
                  step={0.05}
                  value={activePhoto?.zoom || 1}
                  onChange={(e) => updateCharPhoto({ zoom: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <span>Posição X ({activePhoto?.offsetX ?? 50}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={activePhoto?.offsetX ?? 50}
                  onChange={(e) =>
                    updateCharPhoto({ offsetX: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <span>Posição Y ({activePhoto?.offsetY ?? 20}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={activePhoto?.offsetY ?? 20}
                  onChange={(e) =>
                    updateCharPhoto({ offsetY: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </div>
            </div>
          </section>
        )}

        <button
          type="button"
          onClick={onResetTheme}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restaurar Estilo Padrão (Trono de Celestia)
        </button>
      </aside>
    </div>
  );
}
