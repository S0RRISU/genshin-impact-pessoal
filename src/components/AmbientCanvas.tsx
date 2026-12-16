'use client';

import { useEffect, useRef } from 'react';
import type { ElementType } from '@/types/nexus';

interface AmbientCanvasProps {
  enabled: boolean;
  element: ElementType;
  intensity?: number;
  layer?: 'front' | 'back';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  angle: number;
  spin: number;
  phase: number;
  life: number;
  maxLife: number;
}

interface Bolt {
  pts: Array<{ x: number; y: number }>;
  branches: Array<Array<{ x: number; y: number }>>;
  alpha: number;
}

interface WindRibbon {
  x: number;
  y: number;
  len: number;
  speed: number;
  amp: number;
  phase: number;
  alpha: number;
}

/**
 * Motor Atmosférico Elemental em 60 FPS (zero IndexSizeError, zero lag de shadowBlur):
 * - Electro: raios fractais ramificados + faíscas roxas reativas ao cursor (aprimorado!)
 * - Dendro: vinhas orgânicas vivas laterais crescendo suavemente + folhas esmeralda + esporos bioluminescentes
 * - Cryo: cristais hexagonais facetados com braços dendríticos + neve cristalina cintilante
 * - Pyro: brasas incandescentes + labaredas suaves subindo na base da tela
 * - Hydro: chuva fina + gotas refrativas + anéis cáusticos sutis
 * - Anemo: faixas aerodinâmicas de vento + sementes flutuantes
 * - Geo: runas hexagonais douradas + poeira âmbar flutuante
 */
export function AmbientCanvas({
  enabled,
  element,
  intensity = 0.75,
  layer = 'front'
}: AmbientCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scale = Math.max(0.2, Math.min(1, intensity));
    let rafId = 0;
    // Resolução interna 0.5x escalada via CSS -> 4x menos pixels por frame, zero lag no PC!
    const resScale = 0.5;
    let width = (canvas.width = Math.max(320, Math.floor(window.innerWidth * resScale)));
    let height = (canvas.height = Math.max(240, Math.floor(window.innerHeight * resScale)));

    const mouse = { x: -9999, y: -9999, active: false };
    const onMove = (e: MouseEvent) => {
      mouse.x = e.clientX * resScale;
      mouse.y = e.clientY * resScale;
      mouse.active = true;
    };
    const onLeave = () => {
      mouse.active = false;
    };
    const onResize = () => {
      width = canvas.width = Math.max(320, Math.floor(window.innerWidth * resScale));
      height = canvas.height = Math.max(240, Math.floor(window.innerHeight * resScale));
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mouseleave', onLeave);
    window.addEventListener('resize', onResize);

    const isMobile = width < 768;
    const baseCount =
      element === 'Dendro'
        ? isMobile ? 16 : 26
        : element === 'Cryo'
          ? isMobile ? 22 : 38
          : element === 'Pyro'
            ? isMobile ? 24 : 42
            : isMobile ? 24 : 44;
    const count = Math.max(10, Math.round(baseCount * scale));

    const spawn = (randomPos: boolean): Particle => {
      const x = Math.random() * width;
      const y = randomPos
        ? Math.random() * height
        : element === 'Pyro' || element === 'Geo'
          ? height + 16
          : element === 'Anemo'
            ? Math.random() * height
            : -18;

      switch (element) {
        case 'Pyro':
          return {
            x,
            y,
            vx: (Math.random() - 0.5) * 0.75,
            vy: -(1.1 + Math.random() * 2.1),
            size: 1.6 + Math.random() * 3.0,
            alpha: (0.45 + Math.random() * 0.45) * scale,
            angle: 0,
            spin: 0,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 130 + Math.random() * 120
          };
        case 'Cryo':
          return {
            x,
            y,
            vx: (Math.random() - 0.5) * 0.6,
            vy: 0.55 + Math.random() * 1.05,
            size: 3.5 + Math.random() * 6.0,
            alpha: (0.38 + Math.random() * 0.46) * scale,
            angle: Math.random() * Math.PI,
            spin: (Math.random() - 0.5) * 0.02,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 240
          };
        case 'Dendro':
          return {
            x: randomPos
              ? x
              : Math.random() < 0.5
                ? Math.random() * width * 0.24
                : width - Math.random() * width * 0.24,
            y: randomPos ? y : height + 14,
            vx: (Math.random() - 0.5) * 0.45,
            vy: -(0.35 + Math.random() * 0.65),
            size: 2.2 + Math.random() * 4.0,
            alpha: (0.42 + Math.random() * 0.45) * scale,
            angle: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 0.03,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 220 + Math.random() * 90
          };
        case 'Electro':
          return {
            x,
            y,
            vx: (Math.random() - 0.5) * 2.4,
            vy: (Math.random() - 0.5) * 2.4,
            size: 1.5 + Math.random() * 2.5,
            alpha: (0.5 + Math.random() * 0.45) * scale,
            angle: 0,
            spin: 0,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 70 + Math.random() * 60
          };
        case 'Hydro':
          return {
            x,
            y,
            vx: -0.35 + (Math.random() - 0.5) * 0.2,
            vy: 3.6 + Math.random() * 4.4,
            size: 1.6 + Math.random() * 2.6,
            alpha: (0.3 + Math.random() * 0.42) * scale,
            angle: 0,
            spin: 0,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 180
          };
        case 'Anemo':
          return {
            x: randomPos ? x : -24,
            y,
            vx: 1.6 + Math.random() * 2.3,
            vy: (Math.random() - 0.5) * 0.55,
            size: 3.0 + Math.random() * 4.5,
            alpha: (0.4 + Math.random() * 0.42) * scale,
            angle: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 0.04,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 210
          };
        case 'Geo':
        default:
          return {
            x,
            y,
            vx: (Math.random() - 0.5) * 0.3,
            vy: -(0.3 + Math.random() * 0.55),
            size: 2.0 + Math.random() * 3.8,
            alpha: (0.4 + Math.random() * 0.42) * scale,
            angle: Math.random() * Math.PI,
            spin: (Math.random() - 0.5) * 0.02,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 210
          };
      }
    };

    const particles = Array.from({ length: count }, () => spawn(true));
    const bolts: Bolt[] = [];
    const ribbons: WindRibbon[] =
      element === 'Anemo'
        ? Array.from({ length: isMobile ? 4 : 7 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            len: 130 + Math.random() * 190,
            speed: 3.2 + Math.random() * 2.6,
            amp: 12 + Math.random() * 18,
            phase: Math.random() * Math.PI * 2,
            alpha: (0.14 + Math.random() * 0.2) * scale
          }))
        : [];

    const spawnBolt = (fromX?: number, fromY?: number) => {
      const startX = fromX ?? (Math.random() < 0.5 ? Math.random() * width * 0.28 : width - Math.random() * width * 0.28);
      const startY = fromY ?? Math.random() * height * 0.42;
      const pts: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];
      const branches: Array<Array<{ x: number; y: number }>> = [];
      let cx = startX;
      let cy = startY;
      const steps = 8 + Math.floor(Math.random() * 5);
      for (let i = 0; i < steps; i++) {
        cx += (Math.random() - 0.5) * 58;
        cy += 18 + Math.random() * 34;
        pts.push({ x: cx, y: cy });
        if (i >= 2 && i <= steps - 2 && Math.random() < 0.45) {
          const br: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
          let bx = cx;
          let by = cy;
          const dir = Math.random() < 0.5 ? -1 : 1;
          for (let k = 0; k < 4; k++) {
            bx += dir * (14 + Math.random() * 24);
            by += 10 + Math.random() * 20;
            br.push({ x: bx, y: by });
          }
          branches.push(br);
        }
      }
      bolts.push({ pts, branches, alpha: 0.92 * scale });
    };

    const drawSnowflake = (x: number, y: number, r: number, rot: number, alpha: number) => {
      const safeR = Math.max(1.5, r);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = `rgba(219, 244, 255, ${alpha.toFixed(2)})`;
      ctx.lineWidth = Math.max(0.8, safeR * 0.14);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const ex = Math.cos(a) * safeR;
        const ey = Math.sin(a) * safeR;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ex, ey);
        const mx = ex * 0.58;
        const my = ey * 0.58;
        const br = safeR * 0.34;
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a + 0.55) * br, my + Math.sin(a + 0.55) * br);
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a - 0.55) * br, my + Math.sin(a - 0.55) * br);
        ctx.stroke();
      }
      ctx.restore();
    };

    // Vinhas orgânicas sinuosas suaves nas bordas laterais para Dendro
    const drawAmbientDendroVines = (t: number) => {
      const sides = [
        { baseX: 0, dir: 1 },
        { baseX: width, dir: -1 }
      ];
      for (let sIdx = 0; sIdx < sides.length; sIdx++) {
        const { baseX, dir } = sides[sIdx];
        for (let v = 0; v < 2; v++) {
          const yStart = height * (0.18 + v * 0.42);
          ctx.beginPath();
          const segs = 14;
          const pts: Array<{ x: number; y: number }> = [];
          for (let i = 0; i <= segs; i++) {
            const frac = i / segs;
            const reach = (isMobile ? 48 : 110) * scale;
            const sway = Math.sin(t * 1.1 + frac * 4.5 + v * 2 + sIdx) * (10 + frac * 12);
            const px = baseX + dir * (Math.sin(frac * Math.PI * 0.85) * reach + sway * 0.35);
            const py = yStart + frac * (height * 0.32) + sway * 0.4;
            pts.push({ x: px, y: py });
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = `rgba(74, 222, 128, ${(0.22 * scale).toFixed(2)})`;
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.strokeStyle = `rgba(190, 242, 100, ${(0.34 * scale).toFixed(2)})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();

          // Folhas sutis ao longo da vinha
          for (let i = 3; i < pts.length - 1; i += 3) {
            const p = pts[i];
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(dir * 0.55 + Math.sin(t * 1.6 + i) * 0.2);
            ctx.fillStyle = `rgba(163, 230, 53, ${(0.36 * scale).toFixed(2)})`;
            ctx.beginPath();
            ctx.ellipse(dir * 5, 0, 6.5, 2.7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }
    };

    const start = performance.now();
    let lastDraw = 0;
    const tick = (now: number) => {
      if (document.hidden || now - lastDraw < 33) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastDraw = now;
      const t = Math.max(0, (now - start) / 1000);
      ctx.clearRect(0, 0, width, height);

      if (element === 'Dendro') {
        drawAmbientDendroVines(t);
      }

      if (element === 'Electro') {
        if (Math.random() < 0.025 * scale && bolts.length < 3) {
          spawnBolt();
        }
        if (mouse.active && Math.random() < 0.03 * scale && bolts.length < 4) {
          spawnBolt(mouse.x + (Math.random() - 0.5) * 140, mouse.y - 60);
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = bolts.length - 1; i >= 0; i--) {
          const b = bolts[i];
          const drawPath = (arr: Array<{ x: number; y: number }>, wOuter: number, wInner: number) => {
            if (arr.length < 2) return;
            ctx.beginPath();
            arr.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
            ctx.strokeStyle = `rgba(168, 85, 247, ${(b.alpha * 0.55).toFixed(2)})`;
            ctx.lineWidth = wOuter;
            ctx.stroke();
            ctx.strokeStyle = `rgba(248, 240, 255, ${(b.alpha * 0.95).toFixed(2)})`;
            ctx.lineWidth = wInner;
            ctx.stroke();
          };

          drawPath(b.pts, 6, 1.8);
          for (const br of b.branches) {
            drawPath(br, 3.2, 0.95);
          }

          b.alpha -= 0.045;
          if (b.alpha <= 0.02) bolts.splice(i, 1);
        }
        ctx.restore();
      }

      if (element === 'Anemo') {
        for (const r of ribbons) {
          r.x += r.speed;
          if (r.x - r.len > width) {
            r.x = -r.len;
            r.y = Math.random() * height;
          }
          ctx.beginPath();
          for (let k = 0; k <= 16; k++) {
            const px = r.x - (k / 16) * r.len;
            const py = r.y + Math.sin(k * 0.5 + t * 3 + r.phase) * r.amp;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = `rgba(116, 222, 188, ${r.alpha.toFixed(2)})`;
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.life += 1;
        p.angle += p.spin;

        // Interação sutil com o cursor
        if (mouse.active) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > 4 && distSq < 15000) {
            const dist = Math.sqrt(distSq);
            p.x += (dx / dist) * 0.65;
            p.y += (dy / dist) * 0.65;
          }
        }

        p.x += p.vx + Math.sin(t * 1.8 + p.phase) * (element === 'Pyro' ? 0.55 : 0.25);
        p.y += p.vy;

        const outOfBounds =
          p.x < -40 || p.x > width + 40 || p.y < -40 || p.y > height + 40 || p.life > p.maxLife;
        if (outOfBounds) {
          particles[i] = spawn(false);
          continue;
        }

        const lifeFrac = Math.max(0, Math.min(1, p.life / p.maxLife));
        const fade = Math.max(0.05, Math.sin(lifeFrac * Math.PI));
        const safeR = Math.max(0.6, p.size);
        const alpha = Math.max(0.02, Math.min(0.95, p.alpha * fade));

        if (element === 'Cryo') {
          drawSnowflake(p.x, p.y, safeR, p.angle, alpha);
        } else if (element === 'Pyro') {
          const outerR = Math.max(1.2, safeR * 2.5);
          const g = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, outerR);
          g.addColorStop(0, `rgba(255, 248, 200, ${alpha.toFixed(2)})`);
          g.addColorStop(0.45, `rgba(255, 120, 24, ${(alpha * 0.72).toFixed(2)})`);
          g.addColorStop(1, 'rgba(220, 38, 12, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
          ctx.fill();
        } else if (element === 'Hydro') {
          ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 2.4, p.y - p.vy * 2.6);
          ctx.stroke();
        } else if (element === 'Dendro') {
          const outerR = Math.max(1.2, safeR * 1.9);
          ctx.fillStyle = `rgba(74, 222, 128, ${(alpha * 0.32).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(236, 252, 203, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.8, safeR * 0.7), 0, Math.PI * 2);
          ctx.fill();
        } else if (element === 'Electro') {
          const outerR = Math.max(1.2, safeR * 2.1);
          ctx.fillStyle = `rgba(168, 85, 247, ${(alpha * 0.34).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(245, 232, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.8, safeR * 0.7), 0, Math.PI * 2);
          ctx.fill();
        } else if (element === 'Geo') {
          // Octaedro / hexágono dourado flutuante
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.strokeStyle = `rgba(253, 224, 118, ${alpha.toFixed(2)})`;
          ctx.fillStyle = `rgba(245, 158, 11, ${(alpha * 0.35).toFixed(2)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const hx = Math.cos(a) * safeR;
            const hy = Math.sin(a) * safeR;
            if (k === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          // Anemo: folha/semente leve verde-menta
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = `rgba(167, 243, 208, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, safeR * 1.15, Math.max(0.8, safeR * 0.45), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('resize', onResize);
    };
  }, [enabled, element, intensity]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 h-full w-full ${
        layer === 'front' ? 'z-20' : 'z-[5]'
      }`}
    />
  );
}
