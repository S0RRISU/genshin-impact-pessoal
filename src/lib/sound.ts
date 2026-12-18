let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Síntese acústica inspirada na interface oficial do Genshin Impact:
 * - Celesta cristalina / harpa pentatônica (notas puras com harmônico de oitava e decaimento suave)
 * - Sem "bipes" eletrônicos com deslizamento de frequência
 */
function playCelestaNote(
  ctx: AudioContext,
  freq: number,
  startTime: number,
  duration: number,
  volume: number
) {
  // Fundamental pura (sine) + harmônico de oitava suave (efeito celesta/sino de vidro do Genshin)
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc1.type = 'sine';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startTime);
  osc2.frequency.setValueAtTime(freq * 2, startTime);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(4800, freq * 4.5), startTime);
  filter.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 1.4), startTime + duration);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.18, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc1.connect(filter);
  osc2.connect(g2);
  g2.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(startTime + duration + 0.03);
  osc2.stop(startTime + duration + 0.03);
}

export function playChime(
  kind: 'hover' | 'click' | 'element' | 'nav' | 'celebrate' = 'click'
) {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'hover') {
      // Toque de cristal ultra-sutil (estilo hover de botão/card do menu do Genshin)
      playCelestaNote(ctx, 1318.51, now, 0.055, 0.016); // E6 curtinho
      return;
    }

    if (kind === 'click') {
      // Confirmação suave estilo botão do Genshin Impact (duas notas cristalinas limpas)
      playCelestaNote(ctx, 880.0, now, 0.14, 0.032); // A5
      playCelestaNote(ctx, 1318.51, now + 0.035, 0.18, 0.024); // E6
      return;
    }

    if (kind === 'nav') {
      // Troca de aba estilo menu da Paimon / livro de aventuras (quinta justa suave)
      playCelestaNote(ctx, 587.33, now, 0.16, 0.028); // D5
      playCelestaNote(ctx, 880.0, now + 0.045, 0.22, 0.026); // A5
      return;
    }

    if (kind === 'element') {
      // Ressonância de Visão Elemental (acorde pentatônico etéreo)
      playCelestaNote(ctx, 523.25, now, 0.34, 0.026); // C5
      playCelestaNote(ctx, 783.99, now + 0.055, 0.38, 0.024); // G5
      playCelestaNote(ctx, 1174.66, now + 0.11, 0.44, 0.022); // D6
      return;
    }

    // 'celebrate': Arpejo dourado de Desejo 5★ (harpa celestial ascendente)
    const wishNotes = [523.25, 659.25, 783.99, 987.77, 1318.51, 1567.98];
    wishNotes.forEach((freq, i) => {
      playCelestaNote(ctx, freq, now + i * 0.075, 0.55, 0.038);
    });
  } catch {
    // Ignora caso áudio esteja bloqueado pelo navegador
  }
}
