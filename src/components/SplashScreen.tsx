'use client';

import { useEffect, useRef, useState } from 'react';
import { NexusCrest } from '@/components/NexusCrest';
import { REGION_ATMOSPHERE } from '@/lib/assets';
import { playChime } from '@/lib/sound';

const PORTAL_SESSION_KEY = 'teyvat_nexus_portal_entered';

const PORTAL_SCENES = Array.from(
  new Set(
    Object.values(REGION_ATMOSPHERE)
      .map((r) => r.backgroundUrl)
      .filter(Boolean)
  )
);

interface SplashScreenProps {
  /** Indica quando a conta / localStorage / /api/uid terminou de inicializar */
  profileReady: boolean;
  /** Quando já existe snapshot + cache em disco salvo (2ª+ visita), abre quase instantaneamente! */
  fastCachedMode?: boolean;
  /** Lista completa de URLs das artes (personagens, armas, ícones) para decodificar na GPU */
  preloadUrls: string[];
  /** Imagem de fundo atmosférica inicial (opcional) */
  backdropUrl?: string;
}

/** Baixa e decodifica 1 imagem direto na GPU (com timeout de segurança para nunca travar) */
function preloadAndDecodeImage(src: string, timeoutMs = 3500): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    const img = new window.Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };
    img.onerror = finish;
    img.src = src;
  });
}

export function SplashScreen({
  profileReady,
  fastCachedMode = false,
  preloadUrls,
  backdropUrl
}: SplashScreenProps) {
  // 'loading' → 'to-welcome' → 'welcome' → 'rippling' → 'gone' (1ª visita na sessão)
  // 'loading' → 'hide-loader' → 'quick-exit' → 'gone' (F5 na mesma sessão: símbolo some ANTES do véu abrir!)
  const [phase, setPhase] = useState<
    'loading' | 'to-welcome' | 'welcome' | 'rippling' | 'hide-loader' | 'quick-exit' | 'gone'
  >('loading');
  const [percent, setPercent] = useState(0);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [rippleOrigin, setRippleOrigin] = useState<{ x: number; y: number }>({
    x: 50,
    y: 50
  });
  const [rippleProgress, setRippleProgress] = useState(0);
  const [quickExitProgress, setQuickExitProgress] = useState(0);

  const mountedRef = useRef(true);
  const scanStartedRef = useRef(false);
  const preloadRef = useRef(preloadUrls);
  preloadRef.current = preloadUrls;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const scenes = backdropUrl
    ? Array.from(new Set([backdropUrl, ...PORTAL_SCENES]))
    : PORTAL_SCENES;

  // Registra o Service Worker de Cache Permanente em Disco
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  // Etapa 1 (0% → 20%): aguarda conta/perfil real inicializar
  useEffect(() => {
    if (phase !== 'loading' || profileReady) return;
    const id = window.setInterval(() => {
      setPercent((prev) => (prev < 18 ? prev + 2 : prev));
    }, 80);
    return () => window.clearInterval(id);
  }, [phase, profileReady]);

  // Etapa 2 (20% → 100%): varredura real (usa mountedRef em vez de depender de `phase`, nunca cancelando o timer!)
  useEffect(() => {
    if (!profileReady || scanStartedRef.current) return;
    scanStartedRef.current = true;

    const runRealScan = async () => {
      if (!mountedRef.current) return;
      setPercent((prev) => Math.max(prev, 20));

      const allUrls = Array.from(
        new Set([...PORTAL_SCENES, ...preloadRef.current.filter(Boolean)])
      );
      const total = allUrls.length;

      // Checa se já existe cache em disco no Service Worker para acelerar recarregamentos
      let hasDiskCache = false;
      try {
        if ('caches' in window) {
          const cache = await caches.open('teyvat-nexus-assets-v1');
          const keys = await cache.keys();
          hasDiskCache = keys.length >= Math.min(8, total);
        }
      } catch {
        hasDiskCache = false;
      }

      if (total === 0) {
        setPercent(96);
      } else if (fastCachedMode && hasDiskCache) {
        // 2ª+ visita com cache em disco pronto: valida apenas as 12 imagens principais (Hero/topo) em ~250ms e abre instantaneamente!
        const quickUrls = allUrls.filter((u): u is string => Boolean(u)).slice(0, 12);
        await Promise.all(quickUrls.map((u) => preloadAndDecodeImage(u, 450)));
        if (mountedRef.current) setPercent(96);
      } else {
        let completed = 0;
        let cursor = 0;
        const concurrency = hasDiskCache ? 18 : 12;
        const deadline = performance.now() + (hasDiskCache ? 8000 : 24000);

        const worker = async () => {
          while (mountedRef.current && cursor < total && performance.now() < deadline) {
            const url = allUrls[cursor++];
            if (!url) continue;
            await preloadAndDecodeImage(url, hasDiskCache ? 1200 : 3200);
            completed += 1;
            if (mountedRef.current) {
              const realPct = 20 + Math.round((completed / total) * 75);
              setPercent(Math.min(95, realPct));
            }
          }
        };

        await Promise.all(
          Array.from({ length: Math.min(concurrency, total) }, () => worker())
        );
      }

      if (!mountedRef.current) return;

      // Aguarda 2 frames de pintura para as abas Keep-Alive ficarem prontas
      setPercent(98);
      await new Promise<void>((r) =>
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => r()))
      );
      if (!mountedRef.current) return;
      setPercent(100);

      let alreadyEntered = false;
      try {
        alreadyEntered = sessionStorage.getItem(PORTAL_SESSION_KEY) === '1';
      } catch {
        alreadyEntered = false;
      }

      // Pequena pausa em 100% para o usuário ver concluir, depois o símbolo SOME antes do véu abrir!
      window.setTimeout(() => {
        if (!mountedRef.current) return;
        if (alreadyEntered) {
          // 1) Primeiro some o emblema e "Carregando 100%" completamente (260ms)
          setPhase('hide-loader');
          window.setTimeout(() => {
            if (!mountedRef.current) return;
            // 2) Só depois o véu escuro abre/desborra revelando o site limpo!
            setQuickExitProgress(0);
            setPhase('quick-exit');
          }, 280);
        } else {
          // 1) Dissolve o bloco de carregamento (360ms)
          setPhase('to-welcome');
          window.setTimeout(() => {
            if (!mountedRef.current) return;
            // 2) Surge o portal "Bem-vindo ao Teyvat Nexus" com cenários trocando!
            setPhase('welcome');
          }, 380);
        }
      }, 200);
    };

    void runRealScan();
  }, [profileReady]);

  // Troca suave dos cenários de Teyvat EXCLUSIVAMENTE na tela de Boas-vindas (após 100%)
  useEffect(() => {
    if (phase !== 'welcome' || scenes.length <= 1) return;
    const id = window.setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % scenes.length);
    }, 1800);
    return () => window.clearInterval(id);
  }, [phase, scenes.length]);

  // Transição suave no F5 (750ms): véu dissolve + página desborra suavemente (símbolo já sumiu!)
  useEffect(() => {
    if (phase !== 'quick-exit') return;
    let cancelled = false;
    let raf = 0;
    const start = performance.now();
    const duration = 750;

    const animateQuickExit = (now: number) => {
      if (cancelled) return;
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      setQuickExitProgress(eased);
      if (t < 1) {
        raf = window.requestAnimationFrame(animateQuickExit);
      } else {
        setPhase('gone');
      }
    };

    raf = window.requestAnimationFrame(animateQuickExit);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [phase]);

  // Animação 120fps da gota d'água + abertura circular + desfoque → nitidez (1950ms)
  useEffect(() => {
    if (phase !== 'rippling') return;
    let cancelled = false;
    let raf = 0;
    const start = performance.now();
    const duration = 1950;

    const animateRipple = (now: number) => {
      if (cancelled) return;
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setRippleProgress(eased);
      if (t < 1) {
        raf = window.requestAnimationFrame(animateRipple);
      } else {
        setPhase('gone');
      }
    };

    raf = window.requestAnimationFrame(animateRipple);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [phase]);

  const handleEnter = (e: React.MouseEvent<HTMLDivElement>) => {
    if (phase !== 'welcome') return;
    try {
      sessionStorage.setItem(PORTAL_SESSION_KEY, '1');
    } catch {
      // ignora erro de sessionStorage
    }
    const xPct = (e.clientX / Math.max(1, window.innerWidth)) * 100;
    const yPct = (e.clientY / Math.max(1, window.innerHeight)) * 100;
    setRippleOrigin({ x: xPct, y: yPct });
    setRippleProgress(0);
    playChime('element');
    setPhase('rippling');
  };

  if (phase === 'gone') return null;

  const isWelcomeOrRipple = phase === 'welcome' || phase === 'rippling';
  const isQuickExit = phase === 'quick-exit';
  const hideCenterBlock =
    phase === 'hide-loader' || phase === 'quick-exit' || phase === 'to-welcome';

  const portalRadius = rippleProgress * 160;
  const holeStart = Math.max(0, portalRadius - 14);
  const holeEnd = portalRadius + 6;
  const portalMask =
    phase === 'rippling'
      ? `radial-gradient(circle at ${rippleOrigin.x}% ${rippleOrigin.y}%, transparent ${holeStart.toFixed(2)}vmax, rgba(0,0,0,0.45) ${portalRadius.toFixed(2)}vmax, black ${holeEnd.toFixed(2)}vmax)`
      : undefined;

  const backdropBlurPx =
    phase === 'rippling'
      ? Math.max(0, Math.pow(1 - rippleProgress, 1.15) * 28)
      : isQuickExit
        ? Math.max(0, (1 - quickExitProgress) * 20)
        : 0;
  const quickExitVeilOpacity = isQuickExit
    ? Math.max(0, 1 - Math.pow(quickExitProgress, 1.15))
    : 1;
  const waveDisplacement =
    phase === 'rippling' ? Math.sin(rippleProgress * Math.PI) * 32 : 0;
  const waveRadius = rippleProgress * 155;

  return (
    <div
      onClick={phase === 'welcome' ? handleEnter : undefined}
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none ${
        phase === 'welcome' ? 'cursor-pointer' : ''
      } ${phase === 'rippling' || isQuickExit ? 'pointer-events-none' : ''}`}
      style={{
        backdropFilter:
          phase === 'rippling' || isQuickExit
            ? `blur(${backdropBlurPx.toFixed(1)}px)`
            : undefined,
        WebkitBackdropFilter:
          phase === 'rippling' || isQuickExit
            ? `blur(${backdropBlurPx.toFixed(1)}px)`
            : undefined
      }}
    >
      {/* Filtro SVG de refração líquida real */}
      <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
        <defs>
          <filter id="nxWaterRefract" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency={
                phase === 'rippling'
                  ? `${(0.011 + rippleProgress * 0.012).toFixed(4)} ${(0.016 + rippleProgress * 0.009).toFixed(4)}`
                  : '0.014 0.014'
              }
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale={waveDisplacement}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Camada de Fundo */}
      <div
        className="pointer-events-none absolute inset-0 bg-[#040710]"
        style={{
          opacity: quickExitVeilOpacity,
          WebkitMaskImage: portalMask,
          maskImage: portalMask,
          filter: phase === 'rippling' ? 'url(#nxWaterRefract)' : undefined
        }}
      >
        {(isWelcomeOrRipple || phase === 'to-welcome') &&
          scenes.map((src, idx) => {
            const active = idx === sceneIdx && isWelcomeOrRipple;
            return (
              <img
                key={src}
                src={src}
                alt=""
                className={`absolute inset-0 h-full w-full object-cover transition-all duration-[1100ms] ease-out ${
                  active ? 'scale-105 opacity-40' : 'scale-110 opacity-0'
                }`}
              />
            );
          })}
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{
            background: isWelcomeOrRipple
              ? 'radial-gradient(circle at 50% 42%, rgba(241,199,117,0.16) 0%, rgba(56,189,248,0.08) 40%, rgba(4,7,16,0.88) 80%)'
              : 'radial-gradient(circle at 50% 45%, rgba(241,199,117,0.08) 0%, rgba(4,7,16,0.98) 68%)'
          }}
        />
      </div>

      {/* 3 ondas concêntricas líquidas de água (no clique do Bem-vindo) */}
      {phase === 'rippling' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {[0, 0.14, 0.28].map((delay, idx) => {
            const localP = Math.max(0, Math.min(1, (rippleProgress - delay) / (1 - delay)));
            if (localP <= 0) return null;
            const r = localP * 140;
            const ringAlpha = Math.sin(localP * Math.PI) * (0.55 - idx * 0.14);
            return (
              <div
                key={idx}
                className="absolute rounded-full"
                style={{
                  left: `${rippleOrigin.x}%`,
                  top: `${rippleOrigin.y}%`,
                  width: `${r * 2}vmax`,
                  height: `${r * 2}vmax`,
                  transform: 'translate(-50%, -50%)',
                  background: `radial-gradient(circle, transparent 62%, rgba(186, 230, 253, ${(ringAlpha * 0.45).toFixed(3)}) 76%, rgba(255, 255, 255, ${(ringAlpha * 0.72).toFixed(3)}) 84%, rgba(56, 189, 248, ${(ringAlpha * 0.28).toFixed(3)}) 92%, transparent 100%)`,
                  filter: `blur(${(2 + localP * 6).toFixed(1)}px)`,
                  mixBlendMode: 'screen'
                }}
              />
            );
          })}
          <div
            className="absolute rounded-full"
            style={{
              left: `${rippleOrigin.x}%`,
              top: `${rippleOrigin.y}%`,
              width: `${waveRadius * 0.9}vmax`,
              height: `${waveRadius * 0.9}vmax`,
              transform: 'translate(-50%, -50%)',
              background:
                'radial-gradient(circle, rgba(224,242,254,0.22) 0%, rgba(125,211,252,0.08) 45%, transparent 72%)',
              opacity: Math.max(0, 1 - rippleProgress * 1.4),
              filter: 'blur(8px)'
            }}
          />
        </div>
      )}

      {/* Conteúdo Central: some ANTES do véu abrir no F5, nunca fica flutuando na transição! */}
      {!isQuickExit && (
        <div
          className="relative z-10 flex flex-col items-center px-6 text-center transition-all duration-300"
          style={{
            opacity:
              phase === 'rippling'
                ? Math.max(0, 1 - rippleProgress * 2.2)
                : hideCenterBlock
                  ? 0
                  : 1,
            transform:
              phase === 'rippling'
                ? `scale(${(1 + rippleProgress * 0.08).toFixed(3)})`
                : hideCenterBlock
                  ? 'scale(0.95)'
                  : 'scale(1)',
            filter:
              phase === 'rippling'
                ? `blur(${(rippleProgress * 12).toFixed(1)}px)`
                : hideCenterBlock
                  ? 'blur(5px)'
                  : undefined
          }}
        >
          <div className="relative flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28">
            <div className="absolute inset-0 animate-spin rounded-full border border-amber-300/25 border-t-amber-300/90 [animation-duration:2.4s]" />
            <div className="absolute inset-2 animate-spin rounded-full border border-sky-300/20 border-b-sky-300/70 [animation-direction:reverse] [animation-duration:4s]" />
            <NexusCrest className="h-14 w-14 drop-shadow-[0_0_24px_rgba(241,199,117,0.75)] sm:h-16 sm:w-16" />
          </div>

          {!isWelcomeOrRipple ? (
            <>
              <h1 className="mt-5 font-display text-lg font-extrabold tracking-[0.28em] text-amber-100 sm:text-xl">
                TEYVAT NEXUS
              </h1>
              <div className="mt-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-300">
                <span>Carregando</span>
                <span className="font-mono font-extrabold text-amber-300">{percent}%</span>
              </div>
              <div className="mt-3.5 h-1.5 w-56 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-200 to-sky-300 transition-[width] duration-150"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </>
          ) : (
            <>
              <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.38em] text-amber-300/85">
                Bem-vindo ao
              </p>
              <h1 className="mt-1.5 bg-gradient-to-b from-amber-100 via-amber-200 to-amber-400 bg-clip-text font-display text-3xl font-black tracking-[0.22em] text-transparent drop-shadow-[0_4px_24px_rgba(241,199,117,0.35)] sm:text-5xl">
                TEYVAT NEXUS
              </h1>
              <p className="mt-9 animate-pulse text-[11px] font-semibold uppercase tracking-[0.32em] text-amber-100/90 drop-shadow-[0_0_12px_rgba(241,199,117,0.55)]">
                Clique em qualquer lugar para iniciar
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
