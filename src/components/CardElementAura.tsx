'use client';

import { useEffect, useRef } from 'react';
import type { ElementType } from '@/types/nexus';

interface CardElementAuraProps {
  element: ElementType;
  /** 1 = 4★ base | 2 = 4★ SS / 5★ base | 3 = 5★ S/A+ | 4 = 5★ SS Mítico Dourado */
  power?: 1 | 2 | 3 | 4;
}

const ELEMENT_INDEX: Record<ElementType, number> = {
  Pyro: 0,
  Cryo: 1,
  Dendro: 2,
  Electro: 3,
  Hydro: 4,
  Anemo: 5,
  Geo: 6
};

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

/**
 * Fragment Shader WebGL de alta precisão com SDF exato do card côncavo:
 * A aura acompanha milimetricamente os cantos curvados para dentro (zero caixa retangular!).
 */
const FRAG_SRC = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform float uGrow;
uniform vec2 uRes;
uniform float uElement;
uniform float uPower;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = m * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

// Signed Distance Field do card com os 4 cantos curvados para dentro (côncavos)
float sdConcaveCard(vec2 p, vec2 halfSize, float cornerR) {
  vec2 q = abs(p) - halfSize;
  float boxD = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  // Recorte circular côncavo nos 4 cantos
  float cDist = length(abs(p) - halfSize) - cornerR;
  return max(boxD, -cDist);
}

void main() {
  vec2 px = vUv * uRes;
  vec2 center = uRes * 0.5;
  float pad = 34.0;
  vec2 halfCard = max(vec2(30.0), (uRes - vec2(pad * 2.0)) * 0.5);
  vec2 rel = px - center;

  float d = sdConcaveCard(rel, halfCard, 13.0);
  // Máscara suave fora da borda do card (sem vazar dentro nem cortar quadrado)
  float outside = smoothstep(-2.0, 1.5, d);
  float edgeFade = smoothstep(33.0, 4.0, d);
  float rimTight = exp(-abs(d - 2.0) * 0.16);

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (uElement < 0.5) {
    // 0: PYRO — Chamas volumétricas FBM subindo ao redor do contorno côncavo
    vec2 uvF = vec2(rel.x * 0.028, rel.y * 0.024 + uTime * 2.35);
    float n1 = fbm(uvF);
    float n2 = fbm(uvF * 1.9 - vec2(0.0, uTime * 1.4));
    float flameReach = (14.0 + 18.0 * n1 + 7.0 * n2) * uGrow;
    // Fogo sobe mais forte no topo e laterais
    float upwardBoost = smoothstep(halfCard.y, -halfCard.y, rel.y) * 0.45 + 0.72;
    float fMask = smoothstep(flameReach * upwardBoost, -1.0, d) * outside;
    float core = smoothstep(flameReach * 0.42, 0.0, d) * outside * (0.65 + 0.55 * n2);
    vec3 fireCol = mix(vec3(0.88, 0.14, 0.02), vec3(1.0, 0.52, 0.08), clamp(n1 * 1.35, 0.0, 1.0));
    fireCol = mix(fireCol, vec3(1.0, 0.96, 0.72), clamp(core * 1.15, 0.0, 1.0));
    col = fireCol;
    alpha = clamp((fMask * (0.65 + 0.45 * n1) + rimTight * 0.55) * edgeFade, 0.0, 0.95);
  } else if (uElement < 1.5) {
    // 1: CRYO — Geada cristalina + névoa glacial prismática
    vec2 uvC = rel * 0.032 + vec2(uTime * 0.25, -uTime * 0.35);
    float mist = fbm(uvC);
    float crystal = abs(sin((rel.x + rel.y) * 0.09 + uTime * 1.2) * cos((rel.x - rel.y) * 0.09 - uTime * 0.8));
    float halo = smoothstep(24.0 * uGrow, 0.0, d) * outside;
    col = mix(vec3(0.18, 0.68, 0.98), vec3(0.86, 0.97, 1.0), clamp(rimTight * 0.7 + crystal * 0.45 + mist * 0.3, 0.0, 1.0));
    alpha = clamp((halo * (0.45 + 0.42 * mist) + rimTight * 0.7) * edgeFade, 0.0, 0.92);
  } else if (uElement < 2.5) {
    // 2: DENDRO — Bioluminescência esmeralda orgânica pulsante
    float angle = atan(rel.y, rel.x);
    float wave = fbm(vec2(angle * 3.0 + uTime * 0.45, d * 0.08 - uTime * 0.6));
    float halo = smoothstep((18.0 + 11.0 * wave) * uGrow, 0.0, d) * outside;
    col = mix(vec3(0.12, 0.64, 0.24), vec3(0.76, 0.98, 0.42), clamp(wave * 0.85 + rimTight * 0.55, 0.0, 1.0));
    alpha = clamp((halo * 0.68 + rimTight * 0.55) * edgeFade, 0.0, 0.88);
  } else if (uElement < 3.5) {
    // 3: ELECTRO — Corona de plasma violeta alta voltagem
    float flicker = 0.72 + 0.28 * sin(uTime * 22.0 + rel.y * 0.08);
    float arcNoise = fbm(vec2(rel.x * 0.045 + uTime * 3.2, rel.y * 0.045 - uTime * 2.5));
    float halo = smoothstep((16.0 + 13.0 * arcNoise) * uGrow, 0.0, d) * outside;
    col = mix(vec3(0.55, 0.16, 0.96), vec3(0.95, 0.86, 1.0), clamp(rimTight * 0.75 + pow(arcNoise, 2.0), 0.0, 1.0));
    alpha = clamp((halo * 0.72 * flicker + rimTight * 0.72) * edgeFade, 0.0, 0.94);
  } else if (uElement < 4.5) {
    // 4: HYDRO — Cáusticas líquidas e correnteza luminosa
    vec2 uvH = rel * 0.026 + vec2(sin(uTime * 0.9) * 0.6, uTime * 1.1);
    float nA = fbm(uvH);
    float nB = fbm(uvH * 1.6 - vec2(uTime * 0.7, -uTime * 0.5));
    float caustic = pow(1.0 - abs(nA - nB) * 1.8, 3.0);
    float halo = smoothstep((19.0 + 10.0 * nA) * uGrow, 0.0, d) * outside;
    col = mix(vec3(0.05, 0.52, 0.92), vec3(0.74, 0.96, 1.0), clamp(caustic * 0.8 + rimTight * 0.55, 0.0, 1.0));
    alpha = clamp((halo * (0.52 + 0.35 * caustic) + rimTight * 0.62) * edgeFade, 0.0, 0.9);
  } else if (uElement < 5.5) {
    // 5: ANEMO — Correntes suaves de vento esmeralda + névoa de dente-de-leão (sem ranhura giratória!)
    float wind = fbm(vec2(rel.x * 0.028 - uTime * 1.1, rel.y * 0.032 + uTime * 1.4));
    float wisp = fbm(vec2(rel.x * 0.055 + uTime * 0.9, rel.y * 0.045 - uTime * 1.8));
    float reach = (14.0 + 16.0 * wind * wisp) * uGrow * (0.72 + uPower * 0.18);
    float halo = smoothstep(reach, 0.0, d) * outside;
    col = mix(vec3(0.18, 0.78, 0.62), vec3(0.86, 1.0, 0.95), clamp(wisp * 0.65 + rimTight * 0.55, 0.0, 1.0));
    alpha = clamp((halo * 0.58 + rimTight * 0.45) * edgeFade, 0.0, 0.85);
  } else {
    // 6: GEO — Energia cristalina dourada acompanhando o escudo hexagonal
    float pulse = 0.78 + 0.22 * sin(uTime * 3.4);
    float halo = smoothstep(22.0 * uGrow * (0.75 + uPower * 0.16), 0.0, d) * outside;
    col = mix(vec3(0.86, 0.54, 0.08), vec3(1.0, 0.93, 0.65), clamp(rimTight * 0.8, 0.0, 1.0));
    alpha = clamp((halo * 0.48 * pulse + rimTight * 0.65 * pulse) * edgeFade, 0.0, 0.88);
  }

  // Escala visual perceptível entre 4★ (power 1) → 4★ SS / 5★ (power 2-3) → 5★ SS Mítico Dourado (power 4)
  float powerScale = 0.55 + uPower * 0.22;
  if (uPower > 3.5) {
    // Camada extra divina dourada exclusiva do 5★ SS!
    float mythicFlame = fbm(vec2(rel.x * 0.05, rel.y * 0.04 + uTime * 2.6));
    float mythicHalo = smoothstep(28.0 * uGrow, 0.0, d) * outside * mythicFlame;
    col = mix(col, vec3(1.0, 0.88, 0.42), clamp(mythicHalo * 0.55 + rimTight * 0.35, 0.0, 0.65));
    alpha = clamp(alpha * 1.25 + mythicHalo * 0.38 * edgeFade, 0.0, 0.96);
  } else {
    alpha = clamp(alpha * powerScale, 0.0, 0.92);
  }

  gl_FragColor = vec4(col * alpha, alpha * uGrow);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/**
 * Motor VFX Híbrido GPU (WebGL Shader SDF Côncavo + Vetores Orgânicos de Alta Precisão):
 * - Zero contorno retangular vazando nos cantos!
 * - Zero IndexSizeError (todos os raios clamped >= 0.5)!
 * - Electro aprimorado (raios fractais ramificados), Dendro com raízes orgânicas vivas,
 *   Cryo com cristais hexagonais facetados, Pyro com fogo volumétrico FBM na GPU,
 *   Geo mantendo o escudo hexagonal dourado aprovado!
 */
export function CardElementAura({ element, power = 2 }: CardElementAuraProps) {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vecCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const vecCanvas = vecCanvasRef.current;
    if (!glCanvas || !vecCanvas) return;

    const ctx = vecCanvas.getContext('2d');
    if (!ctx) return;

    // Inicializa WebGL Shader na GPU (fallback gracioso para 2D caso GPU indisponível)
    const gl = glCanvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });

    let prog: WebGLProgram | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;
    let uGrowLoc: WebGLUniformLocation | null = null;
    let uResLoc: WebGLUniformLocation | null = null;
    let uElementLoc: WebGLUniformLocation | null = null;
    let uPowerLoc: WebGLUniformLocation | null = null;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (vs && fs) {
        prog = gl.createProgram();
        if (prog) {
          gl.attachShader(prog, vs);
          gl.attachShader(prog, fs);
          gl.linkProgram(prog);
          if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            gl.useProgram(prog);
            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
              gl.STATIC_DRAW
            );
            const posLoc = gl.getAttribLocation(prog, 'aPos');
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
            uTimeLoc = gl.getUniformLocation(prog, 'uTime');
            uGrowLoc = gl.getUniformLocation(prog, 'uGrow');
            uResLoc = gl.getUniformLocation(prog, 'uRes');
            uElementLoc = gl.getUniformLocation(prog, 'uElement');
            uPowerLoc = gl.getUniformLocation(prog, 'uPower');
          } else {
            prog = null;
          }
        }
      }
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const pad = 34;
    let w = 260;
    let h = 390;
    let rafId = 0;

    const resize = () => {
      const rect = vecCanvas.getBoundingClientRect();
      w = Math.max(120, Math.round(rect.width));
      h = Math.max(180, Math.round(rect.height));
      vecCanvas.width = Math.round(w * dpr);
      vecCanvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      glCanvas.width = w;
      glCanvas.height = h;
      if (gl) gl.viewport(0, 0, w, h);
    };

    resize();
    const startTime = performance.now();

    const perimeterPoint = (u: number, expand = 0) => {
      const x0 = pad - expand;
      const y0 = pad - expand;
      const cw = Math.max(40, w - (pad - expand) * 2);
      const ch = Math.max(60, h - (pad - expand) * 2);
      const perim = (cw + ch) * 2;
      let d = (((u % 1) + 1) % 1) * perim;
      if (d < cw) return { x: x0 + d, y: y0, nx: 0, ny: -1, tx: 1, ty: 0 };
      d -= cw;
      if (d < ch) return { x: x0 + cw, y: y0 + d, nx: 1, ny: 0, tx: 0, ty: 1 };
      d -= ch;
      if (d < cw) return { x: x0 + cw - d, y: y0 + ch, nx: 0, ny: 1, tx: -1, ty: 0 };
      d -= cw;
      return { x: x0, y: y0 + ch - d, nx: -1, ny: 0, tx: 0, ty: -1 };
    };

    const seeds = Array.from({ length: 34 }, (_, i) => ({
      u: (i * 0.6180339) % 1,
      phase: i * 1.7 + 0.5,
      size: 2.5 + (i % 5) * 1.4,
      speed: 0.45 + (i % 4) * 0.22,
      side: i % 4
    }));

    // Desenha um floco/cristal hexagonal facetado real de Cryo
    const drawIceCrystal = (
      x: number,
      y: number,
      r: number,
      rot: number,
      alpha: number
    ) => {
      const safeR = Math.max(2, r);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = `rgba(224, 246, 255, ${alpha.toFixed(2)})`;
      ctx.fillStyle = `rgba(125, 211, 252, ${(alpha * 0.35).toFixed(2)})`;
      ctx.lineWidth = 1.25;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const ex = Math.cos(a) * safeR;
        const ey = Math.sin(a) * safeR;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ex, ey);
        // Ramificações cristalinas em cada ponta
        const mx = ex * 0.6;
        const my = ey * 0.6;
        const br = safeR * 0.34;
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a + 0.55) * br, my + Math.sin(a + 0.55) * br);
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a - 0.55) * br, my + Math.sin(a - 0.55) * br);
        ctx.stroke();
      }
      // Núcleo hexagonal translúcido
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const hx = Math.cos(a) * safeR * 0.32;
        const hy = Math.sin(a) * safeR * 0.32;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    // Desenha raiz/vinha orgânica sinuosa com bifurcações vivas (Dendro)
    const drawOrganicRoot = (
      startU: number,
      dir: 1 | -1,
      lengthU: number,
      t: number,
      grow: number,
      seed: number
    ) => {
      const steps = 16;
      const pts: Array<{ x: number; y: number; nx: number; ny: number }> = [];
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const u = startU + dir * frac * lengthU * grow;
        const wave =
          Math.sin(frac * 9.0 + seed + t * 2.2) * (5.5 * frac + 2.5) +
          Math.cos(frac * 4.5 - t * 1.4 + seed) * 3.0;
        const expand = (3 + wave * 0.65 + Math.sin(frac * Math.PI) * 8) * grow;
        pts.push(perimeterPoint(u, expand));
      }

      // Tronco principal da raiz com afinamento orgânico
      for (let i = 0; i < pts.length - 1; i++) {
        const frac = i / (pts.length - 1);
        const lw = Math.max(0.8, (1 - frac * 0.72) * 3.4);
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
        ctx.strokeStyle = `rgba(34, 139, 54, ${(0.88 - frac * 0.35).toFixed(2)})`;
        ctx.lineWidth = lw + 1.4;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Veio interno bioluminescente esmeralda-lima
        ctx.strokeStyle = `rgba(187, 247, 130, ${(0.85 - frac * 0.25).toFixed(2)})`;
        ctx.lineWidth = Math.max(0.6, lw * 0.45);
        ctx.stroke();

        // Galhos/raízes secundárias orgânicas e brotos de folha
        if (i === 4 || i === 8 || i === 12) {
          const p = pts[i];
          const bSign = i % 2 === 0 ? 1 : -1;
          const bx = p.x + p.nx * (9 * grow) + p.ny * bSign * (6 * grow);
          const by = p.y + p.ny * (9 * grow) - p.nx * bSign * (6 * grow);
          const cxCtrl = (p.x + bx) * 0.5 + p.ny * bSign * 4;
          const cyCtrl = (p.y + by) * 0.5 - p.nx * bSign * 4;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.quadraticCurveTo(cxCtrl, cyCtrl, bx, by);
          ctx.strokeStyle = 'rgba(134, 239, 122, 0.85)';
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // Folha brilhante na ponta do broto
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(Math.atan2(by - p.y, bx - p.x) + Math.sin(t * 2.5 + seed) * 0.18);
          ctx.fillStyle = 'rgba(190, 242, 100, 0.9)';
          ctx.beginPath();
          ctx.ellipse(3, 0, Math.max(0.5, 4.2 * grow), Math.max(0.5, 1.9 * grow), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    };

    // Desenha raio fractal ramificado de alta voltagem (Electro)
    const drawLightningArc = (
      startU: number,
      spanU: number,
      t: number,
      grow: number,
      seed: number
    ) => {
      const segs = 12;
      const pts: Array<{ x: number; y: number; nx: number; ny: number }> = [];
      const snap = Math.floor(t * 14 + seed * 3);
      for (let s = 0; s <= segs; s++) {
        const frac = s / segs;
        const jitter =
          Math.sin(snap * 12.9898 + s * 78.233 + seed * 19.1) * 9.5 * Math.sin(frac * Math.PI);
        const pt = perimeterPoint(startU + frac * spanU, (8 + jitter) * grow);
        pts.push(pt);
      }

      // Halo violeta externo
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.72)';
      ctx.lineWidth = 4.6;
      ctx.lineJoin = 'miter';
      ctx.stroke();

      // Núcleo plasma branco-lilás
      ctx.strokeStyle = 'rgba(248, 240, 255, 0.96)';
      ctx.lineWidth = 1.55;
      ctx.stroke();

      // Ramificação secundária saindo do meio do raio
      const mid = pts[Math.floor(segs * 0.45)];
      if (mid) {
        const fx1 = mid.x + mid.nx * 9 * grow + Math.sin(snap + seed) * 6;
        const fy1 = mid.y + mid.ny * 9 * grow + Math.cos(snap + seed) * 6;
        const fx2 = fx1 + mid.nx * 8 * grow - Math.cos(snap * 2) * 5;
        const fy2 = fy1 + mid.ny * 8 * grow + Math.sin(snap * 2) * 5;
        ctx.beginPath();
        ctx.moveTo(mid.x, mid.y);
        ctx.lineTo(fx1, fy1);
        ctx.lineTo(fx2, fy2);
        ctx.strokeStyle = 'rgba(216, 180, 254, 0.85)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    };

    const draw = (now: number) => {
      const t = Math.max(0, (now - startTime) / 1000);
      const grow = Math.max(0.01, Math.min(1, t / 0.25));

      // 1) Atualiza WebGL Shader (GPU)
      if (gl && prog) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(prog);
        if (uTimeLoc) gl.uniform1f(uTimeLoc, t);
        if (uGrowLoc) gl.uniform1f(uGrowLoc, grow);
        if (uResLoc) gl.uniform2f(uResLoc, w, h);
        if (uElementLoc) gl.uniform1f(uElementLoc, ELEMENT_INDEX[element]);
        if (uPowerLoc) gl.uniform1f(uPowerLoc, power);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // 2) Camada Vetorial Orgânica de Alta Precisão
      ctx.clearRect(0, 0, w, h);
      const cw = Math.max(40, w - pad * 2);
      const ch = Math.max(60, h - pad * 2);
      const cx = w / 2;
      const cy = h / 2;

      if (element === 'Geo') {
        // Escudo hexagonal dourado (aprovado 100%, ainda mais polido)
        const pulse = 0.78 + Math.sin(t * 3.4) * 0.22;
        const drawHexShield = (expand: number, lw: number, alpha: number) => {
          const sx = cw / 2 + expand;
          const sy = ch / 2 + expand;
          const cut = 20;
          ctx.beginPath();
          ctx.moveTo(cx - sx + cut, cy - sy);
          ctx.lineTo(cx + sx - cut, cy - sy);
          ctx.lineTo(cx + sx, cy - sy + cut);
          ctx.lineTo(cx + sx, cy + sy - cut);
          ctx.lineTo(cx + sx - cut, cy + sy);
          ctx.lineTo(cx - sx + cut, cy + sy);
          ctx.lineTo(cx - sx, cy + sy - cut);
          ctx.lineTo(cx - sx, cy - sy + cut);
          ctx.closePath();
          ctx.strokeStyle = `rgba(255, 226, 138, ${alpha.toFixed(2)})`;
          ctx.lineWidth = lw;
          ctx.stroke();
        };

        drawHexShield(7 * grow, 2.3, 0.94 * pulse);
        drawHexShield(14 * grow, 1.05, 0.52 * pulse);

        ctx.strokeStyle = `rgba(253, 230, 138, ${(0.45 * pulse * grow).toFixed(2)})`;
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 8; i++) {
          const pt = perimeterPoint((i / 8 + t * 0.045) % 1, 9 * grow);
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3 + t * 0.35;
            const hx = pt.x + Math.cos(a) * 7.5;
            const hy = pt.y + Math.sin(a) * 7.5;
            if (k === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        }
      } else if (element === 'Electro') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let b = 0; b < 4; b++) {
          const startU = ((t * (0.28 + b * 0.07) + b * 0.25) % 1 + 1) % 1;
          drawLightningArc(startU, 0.14 + (b % 2) * 0.06, t, grow, b + 1);
        }
        // Faíscas elétricas saltando do contorno
        for (const s of seeds.slice(0, 16)) {
          const life = (s.u + t * s.speed * 1.4) % 1;
          const pt = perimeterPoint((s.phase * 0.19 + t * 0.09) % 1, (6 + life * 16) * grow);
          const r = Math.max(0.8, (1 - life) * 2.6 * grow);
          ctx.fillStyle = `rgba(243, 232, 255, ${((1 - life) * 0.92).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (element === 'Dendro') {
        // 4 raízes/vinhas orgânicas vivas crescendo e serpenteando pelos 4 lados
        drawOrganicRoot(0.04, 1, 0.2, t, grow, 1.1);
        drawOrganicRoot(0.3, 1, 0.22, t, grow, 2.7);
        drawOrganicRoot(0.55, 1, 0.2, t, grow, 4.3);
        drawOrganicRoot(0.8, 1, 0.2, t, grow, 5.9);

        // Esporos bioluminescentes subindo suavemente
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const s of seeds.slice(0, 18)) {
          const life = (s.u + t * s.speed * 0.5) % 1;
          const pt = perimeterPoint((s.phase * 0.17 + t * 0.025) % 1, (8 + Math.sin(t * 2.5 + s.phase) * 6) * grow);
          const r = Math.max(0.6, 2.6 * Math.sin(life * Math.PI) * grow);
          ctx.fillStyle = `rgba(217, 249, 157, ${(Math.sin(life * Math.PI) * 0.9).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x + Math.sin(t * 2 + s.phase) * 4, pt.y - life * 14, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (element === 'Cryo') {
        // Cristais hexagonais facetados + estilhaços de geada crescendo no contorno côncavo
        for (let i = 0; i < 10; i++) {
          const pt = perimeterPoint((i / 10 + 0.04) % 1, 10 * grow);
          const crystalR = Math.max(3, (6.5 + (i % 3) * 2.8) * grow);
          const shimmer = 0.65 + 0.35 * Math.sin(t * 3.2 + i * 1.4);
          drawIceCrystal(pt.x, pt.y, crystalR, t * 0.25 + i, shimmer);
        }
        // Poeira de neve cintilante
        for (const s of seeds.slice(0, 18)) {
          const life = (s.u + t * s.speed * 0.45) % 1;
          const pt = perimeterPoint(s.phase * 0.13, (6 + life * 14) * grow);
          const r = Math.max(0.6, (1 - life) * 2.2 * grow);
          ctx.fillStyle = `rgba(224, 242, 254, ${((1 - life) * 0.85).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x + Math.sin(t * 2 + s.phase) * 4, pt.y + life * 12, r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (element === 'Pyro') {
        // Brasas incandescentes e faíscas subindo acima das chamas GPU
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const s of seeds.slice(0, 26)) {
          const life = (s.u + t * s.speed * 0.95) % 1;
          const pt = perimeterPoint(s.phase * 0.14, (4 + life * 12) * grow);
          const fx = pt.x + Math.sin(t * 6.5 + s.phase + life * 6) * (6 + life * 6);
          const fy = pt.y - life * 28 * grow;
          const r = Math.max(0.7, (1 - life) * 3.1 * grow);
          ctx.fillStyle =
            life < 0.35
              ? `rgba(255, 250, 205, ${((1 - life) * 0.95).toFixed(2)})`
              : `rgba(255, 118, 24, ${((1 - life) * 0.88).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(fx, fy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (element === 'Hydro') {
        // Bolhas translúcidas especulares e gotas orbitando
        for (const s of seeds.slice(0, 22)) {
          const life = (s.u + t * s.speed * 0.55) % 1;
          const pt = perimeterPoint((s.phase * 0.16) % 1, (6 + Math.sin(t * 2.8 + s.phase) * 5) * grow);
          const bx = pt.x + Math.sin(t * 3 + s.phase) * 4;
          const by = pt.y - life * 18 * grow;
          const r = Math.max(1.2, (1.8 + (s.size % 3.5)) * grow);
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(125, 211, 252, ${((1 - life) * 0.34).toFixed(2)})`;
          ctx.strokeStyle = `rgba(224, 242, 254, ${((1 - life) * 0.9).toFixed(2)})`;
          ctx.lineWidth = 1.1;
          ctx.fill();
          ctx.stroke();
        }
      } else if (element === 'Anemo') {
        // Filetes aerodinâmicos de vento girando continuamente ao redor do card
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let stream = 0; stream < 3; stream++) {
          const head = (t * 0.42 + stream * 0.333) % 1;
          ctx.beginPath();
          for (let k = 0; k < 20; k++) {
            const frac = k / 19;
            const pt = perimeterPoint(
              head - frac * 0.16,
              (7 + Math.sin(t * 5.2 + k * 0.45 + stream * 2) * 5) * grow
            );
            if (k === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.strokeStyle = 'rgba(110, 231, 183, 0.72)';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.strokeStyle = 'rgba(236, 253, 245, 0.9)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [element, power]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[34px] z-0 h-[calc(100%+68px)] w-[calc(100%+68px)]"
    >
      <canvas ref={glCanvasRef} className="absolute inset-0 h-full w-full" />
      <canvas ref={vecCanvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
