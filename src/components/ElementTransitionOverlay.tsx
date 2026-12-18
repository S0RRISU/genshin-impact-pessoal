'use client';

import { useEffect, useRef, useState } from 'react';
import { ElementIcon } from '@/components/ElementIcon';
import type { ElementType } from '@/types/nexus';

interface ElementTransitionOverlayProps {
  element: ElementType;
  enabled: boolean;
  isLightMode: boolean;
  borderIntensity?: number;
  foregroundIntensity?: number;
}

const ELEMENT_INDEX: Record<ElementType, number> = {
  Pyro: 0,
  Hydro: 1,
  Cryo: 2,
  Dendro: 3,
  Electro: 4,
  Geo: 5,
  Anemo: 6
};

const ELEMENT_BADGE_COLOR: Record<ElementType, string> = {
  Pyro: '#fb923c',
  Hydro: '#38bdf8',
  Cryo: '#a5f3fc',
  Dendro: '#4ade80',
  Electro: '#c084fc',
  Geo: '#fbbf24',
  Anemo: '#5eead4'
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
 * Shader WebGL 3D Volumétrico Perimetral para os 7 Elementos:
 * - Usa iluminação especular (normal sintético por gradiente de altura), camadas de profundidade
 *   e fBM turbulento restrito estritamente às bordas e cantos da tela (centro 100% limpo).
 * - uFade controla o desaparecimento gradual do elemento antigo e o surgimento do novo (sem escurecer a tela).
 */
const FRAG_SRC = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform float uFade;
uniform vec2 uRes;
uniform float uElement;
uniform float uLightMode;
uniform vec2 uPointer;
uniform float uPointerEnergy;

float hash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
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
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(3.1, 7.4);
    a *= 0.5;
  }
  return v;
}

// Voronoi celular para facetas 3D de Cryo, Geo e cáusticas de Hydro
float voronoi(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(hash(n + g), hash(n + g + vec2(17.0, 31.0)));
      o = 0.5 + 0.42 * sin(uTime * 0.45 + 6.2831 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) md = d;
    }
  }
  return sqrt(md);
}

void main() {
  vec2 uv = vUv;
  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  vec2 p = (uv - 0.5) * aspect;

  // Distância até a borda mais próxima (0 na borda externa, cresce para o centro)
  float edgeX = min(uv.x, 1.0 - uv.x);
  float edgeY = min(uv.y, 1.0 - uv.y);
  float edgeDist = min(edgeX * aspect.x, edgeY);

  // Peso extra nos 4 cantos + campo de força interativo ao redor do mouse/dedo
  float cornerDist = length(max(abs(uv - 0.5) - vec2(0.36, 0.32), 0.0) * aspect);
  float rim = smoothstep(0.145, 0.0, edgeDist);
  float cornerBoost = smoothstep(0.0, 0.22, cornerDist);

  // Interação física com cursor (PC) e arrasto do dedo (Mobile)
  vec2 ptrDelta = (uv - uPointer) * aspect;
  float ptrDist = length(ptrDelta);
  float ptrField = exp(-ptrDist * 7.5) * uPointerEnergy;
  // Deslocamento suave das coordenadas pelo campo de força do dedo/mouse
  p -= ptrDelta * ptrField * 0.22;

  float mask = clamp(rim * 0.82 + cornerBoost * 0.68 + ptrField * 0.42, 0.0, 1.0);

  if (mask < 0.005 || uFade < 0.005) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float t = uTime;

  // 0: PYRO — Chamas volumétricas 3D com núcleo branco-ouro, laranja profundo e brasas
  if (uElement < 0.5) {
    vec2 q = p * 5.2 + vec2(0.0, -t * 1.15);
    float n1 = fbm(q);
    float n2 = fbm(q * 2.1 + vec2(n1 * 1.8, -t * 0.7));
    float flame = smoothstep(0.28, 0.88, n2 * mask * 1.55);
    float core = smoothstep(0.58, 0.96, n2 * mask * 1.65);
    vec3 deepRed = vec3(0.75, 0.14, 0.04);
    vec3 brightOrange = vec3(1.0, 0.48, 0.1);
    vec3 hotGold = vec3(1.0, 0.92, 0.65);
    col = mix(deepRed, brightOrange, flame);
    col = mix(col, hotGold, core);
    // Brasas 3D flutuantes nas bordas
    float sparks = smoothstep(0.84, 0.96, noise(p * 26.0 + vec2(sin(t), -t * 3.2))) * mask;
    col += vec3(1.0, 0.85, 0.45) * sparks * 1.2;
    alpha = clamp(flame * 0.72 + sparks * 0.65 + rim * 0.14, 0.0, 0.88);
  }
  // 1: HYDRO — Água líquida 3D com relevo especular (highlights brancos) e cáusticas
  else if (uElement < 1.5) {
    vec2 q = p * 4.5 + vec2(t * 0.35, -t * 0.25);
    float h0 = fbm(q);
    float hx = fbm(q + vec2(0.04, 0.0));
    float hy = fbm(q + vec2(0.0, 0.04));
    vec3 norm = normalize(vec3((h0 - hx) * 6.5, (h0 - hy) * 6.5, 1.0));
    vec3 lightDir = normalize(vec3(0.45, 0.65, 0.85));
    float spec = pow(max(dot(norm, lightDir), 0.0), 14.0);
    float caustic = pow(1.0 - clamp(voronoi(p * 6.5 + vec2(t * 0.2, -t * 0.18)), 0.0, 1.0), 3.2);
    float wave = smoothstep(0.22, 0.82, h0 * mask * 1.5);
    vec3 deepOcean = vec3(0.05, 0.32, 0.72);
    vec3 aqua = vec3(0.22, 0.76, 0.98);
    vec3 foam = vec3(0.9, 0.98, 1.0);
    col = mix(deepOcean, aqua, wave);
    col += aqua * caustic * 0.75 + foam * spec * 1.15;
    alpha = clamp(wave * 0.65 + spec * 0.45 + caustic * 0.32 + rim * 0.12, 0.0, 0.86);
  }
  // 2: CRYO — Cristais de gelo facetados 3D com refração prismática nos cantos
  else if (uElement < 2.5) {
    float v1 = voronoi(p * 7.5);
    float v2 = voronoi(p * 14.0 + vec2(2.3, -1.7));
    float facet = smoothstep(0.18, 0.78, (1.0 - v1) * mask * 1.6);
    float shardEdge = smoothstep(0.08, 0.0, abs(v1 - v2 * 0.55)) * mask;
    float frost = fbm(p * 8.0 + vec2(t * 0.08, -t * 0.06)) * mask;
    vec3 iceBlue = vec3(0.25, 0.62, 0.92);
    vec3 crystalCyan = vec3(0.68, 0.94, 1.0);
    vec3 glisten = vec3(0.96, 0.99, 1.0);
    col = mix(iceBlue, crystalCyan, facet);
    col = mix(col, glisten, clamp(shardEdge * 0.9 + pow(frost, 2.0), 0.0, 1.0));
    alpha = clamp(facet * 0.68 + shardEdge * 0.55 + rim * 0.16, 0.0, 0.86);
  }
  // 3: DENDRO — Camadas de folhagem esmeralda volumétrica e esporos bioluminescentes
  else if (uElement < 3.5) {
    vec2 q = p * 4.8 + vec2(sin(t * 0.35) * 0.25, t * 0.18);
    float canopy = fbm(q);
    float veins = fbm(q * 2.4 + canopy * 1.4);
    float glowLeaf = smoothstep(0.26, 0.85, veins * mask * 1.5);
    float spores = smoothstep(0.83, 0.96, noise(p * 22.0 + vec2(sin(t * 0.6), -t * 0.85))) * mask;
    vec3 deepForest = vec3(0.06, 0.42, 0.2);
    vec3 emerald = vec3(0.26, 0.84, 0.44);
    vec3 limeGold = vec3(0.84, 1.0, 0.58);
    col = mix(deepForest, emerald, glowLeaf);
    col += limeGold * (spores * 1.25 + pow(glowLeaf, 2.5) * 0.35);
    alpha = clamp(glowLeaf * 0.64 + spores * 0.6 + rim * 0.12, 0.0, 0.84);
  }
  // 4: ELECTRO — Raios elétricos afiados estilo Inazuma com núcleo branco-lilás e halo violeta profundo
  else if (uElement < 4.5) {
    float flick = 0.72 + 0.28 * sin(t * 9.0 + noise(p * 3.0) * 6.28);
    float ridge1 = 1.0 - abs(fbm(p * 4.2 + vec2(t * 0.55, -t * 0.42)) * 2.0 - 1.0);
    float ridge2 = 1.0 - abs(fbm(p * 7.8 - vec2(t * 0.85, t * 0.6)) * 2.0 - 1.0);
    float bolt1 = pow(clamp(ridge1, 0.0, 1.0), 10.0) * mask;
    float bolt2 = pow(clamp(ridge2, 0.0, 1.0), 14.0) * mask;
    float aura = smoothstep(0.25, 0.85, fbm(p * 3.2 + vec2(t * 0.22, -t * 0.18)) * mask * 1.4);
    float spark = smoothstep(0.86, 0.97, noise(p * 28.0 + vec2(t * 2.4, -t * 2.1))) * mask;
    vec3 deepIndigo = vec3(0.24, 0.06, 0.58);
    vec3 electricViolet = vec3(0.68, 0.36, 1.0);
    vec3 coreWhite = vec3(0.97, 0.94, 1.0);
    col = mix(deepIndigo, electricViolet, aura);
    col += electricViolet * (bolt1 * 1.6 + bolt2 * 1.3) * flick;
    col += coreWhite * clamp((bolt1 * 1.1 + bolt2 * 1.4 + spark) * flick, 0.0, 1.4);
    alpha = clamp(aura * 0.48 + (bolt1 + bolt2) * 0.85 + spark * 0.5 + rim * 0.14, 0.0, 0.88);
  }
  // 5: GEO — Cristais dourados lapidados 3D com brilho metálico e poeira de ouro
  else if (uElement < 5.5) {
    float v = voronoi(p * 6.2);
    float vHi = voronoi(p * 11.0 + vec2(1.4, 2.1));
    float bevel = smoothstep(0.2, 0.82, (1.0 - v) * mask * 1.65);
    float ridge = smoothstep(0.09, 0.0, abs(v - vHi * 0.6)) * mask;
    float dust = smoothstep(0.85, 0.96, noise(p * 24.0 + vec2(0.0, -t * 0.7))) * mask;
    vec3 bronze = vec3(0.58, 0.34, 0.06);
    vec3 gold = vec3(0.98, 0.76, 0.22);
    vec3 specular = vec3(1.0, 0.96, 0.78);
    col = mix(bronze, gold, bevel);
    col = mix(col, specular, clamp(ridge * 0.85 + dust, 0.0, 1.0));
    alpha = clamp(bevel * 0.66 + ridge * 0.55 + dust * 0.5 + rim * 0.14, 0.0, 0.86);
  }
  // 6: ANEMO — Correntes volumétricas de vento turquesa deslizando pelas bordas
  else {
    vec2 swirl = p * 4.4;
    float ang = atan(swirl.y, swirl.x) + length(swirl) * 1.4 - t * 0.75;
    vec2 flow = vec2(cos(ang), sin(ang)) * length(swirl);
    float wind = fbm(flow * 1.6 + vec2(t * 0.55, -t * 0.3));
    float streak = smoothstep(0.32, 0.86, wind * mask * 1.6);
    vec3 teal = vec3(0.08, 0.64, 0.58);
    vec3 mint = vec3(0.45, 0.96, 0.86);
    vec3 airWhite = vec3(0.92, 1.0, 0.98);
    col = mix(teal, mint, streak);
    col = mix(col, airWhite, pow(streak, 3.0) * 0.7);
    alpha = clamp(streak * 0.65 + rim * 0.14, 0.0, 0.82);
  }

  // Realce especular sutil onde o mouse/dedo interage com o elemento
  col += col * ptrField * 0.45 + vec3(0.18) * ptrField * alpha;

  // Suaviza no Modo Claro para harmonizar com o pergaminho sem pesar
  float modeScale = uLightMode > 0.5 ? 0.58 : 0.92;
  float finalAlpha = clamp(alpha * uFade * modeScale, 0.0, 0.88);
  gl_FragColor = vec4(col * finalAlpha, finalAlpha);
}
`;

export function ElementTransitionOverlay({
  element,
  enabled,
  isLightMode,
  borderIntensity = 1,
  foregroundIntensity = 1
}: ElementTransitionOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetElementRef = useRef<ElementType>(element);
  const displayedElementRef = useRef<ElementType>(element);
  const fadeRef = useRef<number>(1);
  const phaseRef = useRef<'idle' | 'out' | 'in'>('idle');
  const lightModeRef = useRef<boolean>(isLightMode);
  const borderIntRef = useRef<number>(borderIntensity);
  const fgIntRef = useRef<number>(foregroundIntensity);

  const [badgeElement, setBadgeElement] = useState<ElementType | null>(null);
  const [badgeKey, setBadgeKey] = useState(0);

  useEffect(() => {
    lightModeRef.current = isLightMode;
  }, [isLightMode]);

  useEffect(() => {
    borderIntRef.current = borderIntensity;
  }, [borderIntensity]);

  useEffect(() => {
    fgIntRef.current = foregroundIntensity;
  }, [foregroundIntensity]);

  // Quando o elemento muda: o elemento anterior some gradativamente (phase='out')
  // e então o novo elemento surge gradativamente (phase='in') — SEM escurecer a tela!
  useEffect(() => {
    if (!enabled) {
      targetElementRef.current = element;
      displayedElementRef.current = element;
      fadeRef.current = 1;
      phaseRef.current = 'idle';
      setBadgeElement(null);
      return;
    }

    if (targetElementRef.current !== element) {
      targetElementRef.current = element;
      phaseRef.current = 'out';
      setBadgeElement(element);
      setBadgeKey((k) => k + 1);
      const t = window.setTimeout(() => {
        setBadgeElement((curr) => (curr === element ? null : curr));
      }, 1150);
      return () => window.clearTimeout(t);
    }
  }, [element, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true
    });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const locPos = gl.getAttribLocation(prog, 'aPos');
    const locTime = gl.getUniformLocation(prog, 'uTime');
    const locFade = gl.getUniformLocation(prog, 'uFade');
    const locRes = gl.getUniformLocation(prog, 'uRes');
    const locEl = gl.getUniformLocation(prog, 'uElement');
    const locLight = gl.getUniformLocation(prog, 'uLightMode');
    const locPtr = gl.getUniformLocation(prog, 'uPointer');
    const locPtrEnergy = gl.getUniformLocation(prog, 'uPointerEnergy');

    const ptr = { x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5, energy: 0 };
    const onPointerMove = (e: PointerEvent) => {
      ptr.targetX = e.clientX / Math.max(window.innerWidth, 1);
      ptr.targetY = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
      ptr.energy = Math.min(1, ptr.energy + 0.45);
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      ptr.targetX = t.clientX / Math.max(window.innerWidth, 1);
      ptr.targetY = 1.0 - t.clientY / Math.max(window.innerHeight, 1);
      ptr.energy = Math.min(1, ptr.energy + 0.55);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    const resize = () => {
      // Resolução 0.45x para fluidez extrema (120fps) sem pesar GPU nem causar engasgos no scroll
      const scale = Math.min(window.devicePixelRatio || 1, 1.2) * 0.45;
      const w = Math.max(1, Math.floor(window.innerWidth * scale));
      const h = Math.max(1, Math.floor(window.innerHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    // Camada de Primeiro Plano 3D (z-[35], passando NA FRENTE da interface com profundidade/bokeh!)
    const fgCanvas = fgCanvasRef.current;
    const fgCtx = fgCanvas ? fgCanvas.getContext('2d') : null;
    const syncFgSize = () => {
      if (!fgCanvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const fw = Math.max(1, Math.floor(window.innerWidth * dpr));
      const fh = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (fgCanvas.width !== fw || fgCanvas.height !== fh) {
        fgCanvas.width = fw;
        fgCanvas.height = fh;
      }
      fgCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncFgSize();
    window.addEventListener('resize', syncFgSize);

    interface FgParticle {
      x: number;
      y: number;
      z: number; // 0.35 (médio) .. 1.0 (bem perto da câmera, maior e com brilho/bokeh)
      vx: number;
      vy: number;
      rot: number;
      vrot: number;
      phase: number;
      variant: 0 | 1 | 2; // 3 formas distintas por elemento para nunca parecer repetitivo!
    }

    const PARTICLE_COUNT = 22;
    const fgParticles: FgParticle[] = Array.from({ length: PARTICLE_COUNT }, (_, idx) => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      z: 0.35 + Math.random() * 0.65,
      vx: (Math.random() - 0.5) * 28,
      vy: (Math.random() - 0.5) * 28,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 1.5,
      phase: Math.random() * Math.PI * 2,
      variant: (idx % 3) as 0 | 1 | 2
    }));

    const drawForeground = (t: number, dtSec: number) => {
      if (!fgCtx || !fgCanvas) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      fgCtx.clearRect(0, 0, W, H);
      const f = fadeRef.current;
      const fgInt = fgIntRef.current;
      if (f < 0.01 || fgInt <= 0.01) return;

      const el = displayedElementRef.current;
      const lightScale = lightModeRef.current ? 0.68 : 1.0;
      const activeCount = Math.max(
        1,
        Math.min(fgParticles.length, Math.round(fgParticles.length * Math.min(1, fgInt)))
      );
      const ptrPxX = ptr.x * W;
      const ptrPxY = (1 - ptr.y) * H;

      for (let pi = 0; pi < activeCount; pi++) {
        const p = fgParticles[pi];
        const depthSpeed = 0.55 + p.z * 0.9;
        // Movimento característico e fiel a cada elemento
        if (el === 'Pyro') {
          p.x += (Math.sin(t * 1.4 + p.phase) * 22 + p.vx * 0.25) * dtSec * depthSpeed;
          p.y -= (34 + p.z * 48) * dtSec;
        } else if (el === 'Hydro') {
          p.x += Math.sin(t * 0.9 + p.phase) * 16 * dtSec * depthSpeed;
          p.y -= (18 + p.z * 26) * dtSec;
        } else if (el === 'Cryo') {
          p.x += Math.sin(t * 0.8 + p.phase) * 18 * dtSec * depthSpeed;
          p.y += (22 + p.z * 30) * dtSec;
        } else if (el === 'Dendro') {
          p.x += (Math.sin(t * 1.1 + p.phase) * 20 + 8) * dtSec * depthSpeed;
          p.y += (Math.cos(t * 0.7 + p.phase) * 12 - 6) * dtSec * depthSpeed;
        } else if (el === 'Electro') {
          p.x += (p.vx * 1.8 + Math.sin(t * 5 + p.phase) * 30) * dtSec * depthSpeed;
          p.y += (p.vy * 1.8 + Math.cos(t * 4.2 + p.phase) * 24) * dtSec * depthSpeed;
        } else if (el === 'Geo') {
          p.x += Math.sin(t * 0.5 + p.phase) * 10 * dtSec * depthSpeed;
          p.y -= (12 + p.z * 16) * dtSec;
        } else {
          // Anemo
          p.x += (44 + p.z * 54) * dtSec;
          p.y += Math.sin(t * 1.6 + p.phase) * 26 * dtSec * depthSpeed;
        }

        // Interação física com mouse/dedo nas partículas da frente
        if (ptr.energy > 0.05) {
          const dx = p.x - ptrPxX;
          const dy = p.y - ptrPxY;
          const dist = Math.hypot(dx, dy);
          if (dist > 1 && dist < 170) {
            const push = ((1 - dist / 170) * 130 * ptr.energy * p.z) * dtSec;
            p.x += (dx / dist) * push;
            p.y += (dy / dist) * push;
          }
        }

        p.rot += p.vrot * dtSec;

        // Wrap suave nas bordas
        if (p.x < -30) p.x = W + 24;
        if (p.x > W + 30) p.x = -24;
        if (p.y < -30) p.y = H + 24;
        if (p.y > H + 30) p.y = -24;

        const baseSize = 3 + p.z * 7.5;
        const alpha = Math.min(0.95, (0.28 + p.z * 0.45) * f * lightScale * fgInt);

        fgCtx.save();
        fgCtx.translate(p.x, p.y);
        fgCtx.rotate(p.rot);
        fgCtx.globalAlpha = alpha;

        if (el === 'Pyro') {
          // Brasa incandescente 3D com núcleo branco-ouro e halo laranja-fogo
          const r = baseSize * 1.45;
          const g = fgCtx.createRadialGradient(0, 0, 0, 0, 0, r);
          g.addColorStop(0, 'rgba(255, 250, 220, 1)');
          g.addColorStop(0.35, 'rgba(251, 146, 60, 0.9)');
          g.addColorStop(0.75, 'rgba(239, 68, 68, 0.35)');
          g.addColorStop(1, 'rgba(239, 68, 68, 0)');
          fgCtx.fillStyle = g;
          fgCtx.beginPath();
          fgCtx.ellipse(0, 0, r * 0.7, r * 1.3, 0, 0, Math.PI * 2);
          fgCtx.fill();
        } else if (el === 'Hydro') {
          // Bolha de água 3D translúcida com reflexo especular branco
          const r = baseSize * 1.1;
          const g = fgCtx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
          g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
          g.addColorStop(0.35, 'rgba(125, 211, 252, 0.45)');
          g.addColorStop(0.85, 'rgba(37, 99, 235, 0.25)');
          g.addColorStop(1, 'rgba(56, 189, 248, 0.75)');
          fgCtx.fillStyle = g;
          fgCtx.beginPath();
          fgCtx.arc(0, 0, r, 0, Math.PI * 2);
          fgCtx.fill();
        } else if (el === 'Cryo') {
          // CRYO DIVERSIFICADO: (0) Floco de neve de 6 pontas com ramos, (1) Estrela de gelo do jogo, (2) Caco prismático
          const r = baseSize * 1.35;
          fgCtx.strokeStyle = 'rgba(224, 248, 255, 0.92)';
          fgCtx.fillStyle = 'rgba(186, 230, 253, 0.82)';
          fgCtx.shadowColor = '#38bdf8';
          fgCtx.shadowBlur = 10 * p.z;
          if (p.variant === 0) {
            // Floco de gelo 6 pontas com ramificações
            fgCtx.lineWidth = 1.1 + p.z * 0.6;
            for (let a = 0; a < 6; a++) {
              const ang = (a * Math.PI) / 3;
              const cx = Math.cos(ang);
              const sy = Math.sin(ang);
              fgCtx.beginPath();
              fgCtx.moveTo(0, 0);
              fgCtx.lineTo(cx * r, sy * r);
              // micro-ramos em V
              const bx = cx * r * 0.62;
              const by = sy * r * 0.62;
              fgCtx.moveTo(bx, by);
              fgCtx.lineTo(bx + Math.cos(ang + 0.6) * r * 0.32, by + Math.sin(ang + 0.6) * r * 0.32);
              fgCtx.moveTo(bx, by);
              fgCtx.lineTo(bx + Math.cos(ang - 0.6) * r * 0.32, by + Math.sin(ang - 0.6) * r * 0.32);
              fgCtx.stroke();
            }
          } else if (p.variant === 1) {
            // Cristal Cryo de 4 pontas + núcleo brilhante
            fgCtx.beginPath();
            for (let i = 0; i < 8; i++) {
              const ang = (i * Math.PI) / 4;
              const rad = i % 2 === 0 ? r * 1.05 : r * 0.34;
              if (i === 0) fgCtx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
              else fgCtx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            }
            fgCtx.closePath();
            fgCtx.fill();
          } else {
            // Caco de gelo facetado 3D
            const g = fgCtx.createLinearGradient(-r, -r, r, r);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.5, '#7dd3fc');
            g.addColorStop(1, '#0284c7');
            fgCtx.fillStyle = g;
            fgCtx.beginPath();
            fgCtx.moveTo(0, -r * 1.15);
            fgCtx.lineTo(r * 0.45, -r * 0.15);
            fgCtx.lineTo(0, r * 1.05);
            fgCtx.lineTo(-r * 0.45, r * 0.15);
            fgCtx.closePath();
            fgCtx.fill();
          }
        } else if (el === 'Dendro') {
          // DENDRO DIVERSIFICADO: (0) Folha detalhada com nervura, (1) Folha dupla de broto, (2) Folha curva com brilho esmeralda
          const r = baseSize * 1.45;
          const g = fgCtx.createLinearGradient(-r, -r * 0.4, r, r * 0.4);
          g.addColorStop(0, '#15803d');
          g.addColorStop(0.5, '#4ade80');
          g.addColorStop(1, '#d9f99d');
          fgCtx.fillStyle = g;
          fgCtx.shadowColor = '#22c55e';
          fgCtx.shadowBlur = 8 * p.z;
          if (p.variant === 0) {
            // Folha completa com haste e nervura central
            fgCtx.beginPath();
            fgCtx.moveTo(-r, 0);
            fgCtx.bezierCurveTo(-r * 0.35, -r * 0.85, r * 0.45, -r * 0.72, r, 0);
            fgCtx.bezierCurveTo(r * 0.45, r * 0.72, -r * 0.35, r * 0.85, -r, 0);
            fgCtx.closePath();
            fgCtx.fill();
            fgCtx.strokeStyle = 'rgba(236, 252, 203, 0.85)';
            fgCtx.lineWidth = 0.9;
            fgCtx.beginPath();
            fgCtx.moveTo(-r * 1.15, 0);
            fgCtx.lineTo(r * 0.82, 0);
            fgCtx.stroke();
          } else if (p.variant === 1) {
            // Broto de 2 folhas Dendro
            for (const dir of [-1, 1]) {
              fgCtx.save();
              fgCtx.rotate(dir * 0.48);
              fgCtx.beginPath();
              fgCtx.moveTo(0, 0);
              fgCtx.quadraticCurveTo(r * 0.55, -r * 0.55 * dir, r * 1.05, 0);
              fgCtx.quadraticCurveTo(r * 0.55, r * 0.35 * dir, 0, 0);
              fgCtx.fill();
              fgCtx.restore();
            }
          } else {
            // Folha longa esmeralda flutuando de lado
            fgCtx.beginPath();
            fgCtx.moveTo(-r * 1.1, r * 0.15);
            fgCtx.quadraticCurveTo(0, -r * 0.7, r * 1.1, -r * 0.1);
            fgCtx.quadraticCurveTo(0, r * 0.45, -r * 1.1, r * 0.15);
            fgCtx.fill();
          }
        } else if (el === 'Electro') {
          // Centelha de plasma 3D com núcleo branco incandescente, halo violeta e estática sutil
          const pulse = 0.65 + 0.35 * Math.sin(t * 8.5 + p.phase * 3.0);
          const r = baseSize * 1.35 * pulse;
          const g = fgCtx.createRadialGradient(0, 0, 0, 0, 0, r);
          g.addColorStop(0, 'rgba(255, 255, 255, 1)');
          g.addColorStop(0.28, 'rgba(216, 180, 254, 0.92)');
          g.addColorStop(0.62, 'rgba(147, 51, 234, 0.42)');
          g.addColorStop(1, 'rgba(126, 34, 206, 0)');
          fgCtx.fillStyle = g;
          fgCtx.beginPath();
          fgCtx.arc(0, 0, r, 0, Math.PI * 2);
          fgCtx.fill();
          // Estrela fina de 4 pontas (brilho elétrico nítido estilo Inazuma)
          fgCtx.strokeStyle = 'rgba(245, 232, 255, 0.85)';
          fgCtx.lineWidth = 0.9 + p.z * 0.5;
          fgCtx.beginPath();
          fgCtx.moveTo(-r * 1.15, 0);
          fgCtx.lineTo(r * 1.15, 0);
          fgCtx.moveTo(0, -r * 1.15);
          fgCtx.lineTo(0, r * 1.15);
          fgCtx.stroke();
        } else if (el === 'Geo') {
          // GEO DIVERSIFICADO: (0) Símbolo oficial do Geo (escudo losango com contorno e núcleo), (1) Hexágono de escudo Zhongli, (2) Cristal dourado lapidado
          const r = baseSize * 1.35;
          const g = fgCtx.createLinearGradient(-r, -r, r, r);
          g.addColorStop(0, '#fffbeb');
          g.addColorStop(0.45, '#fbbf24');
          g.addColorStop(1, '#b45309');
          fgCtx.fillStyle = g;
          fgCtx.strokeStyle = '#fde68a';
          fgCtx.shadowColor = '#f59e0b';
          fgCtx.shadowBlur = 10 * p.z;
          if (p.variant === 0) {
            // Símbolo autêntico do Geo do jogo (escudo losango + ponta inferior + núcleo central)
            fgCtx.lineWidth = 1.4;
            fgCtx.beginPath();
            fgCtx.moveTo(0, -r * 1.05);
            fgCtx.lineTo(r * 0.78, -r * 0.25);
            fgCtx.lineTo(r * 0.55, r * 0.52);
            fgCtx.lineTo(0, r * 1.08);
            fgCtx.lineTo(-r * 0.55, r * 0.52);
            fgCtx.lineTo(-r * 0.78, -r * 0.25);
            fgCtx.closePath();
            fgCtx.stroke();
            // Núcleo losango interno preenchido
            fgCtx.beginPath();
            fgCtx.moveTo(0, -r * 0.48);
            fgCtx.lineTo(r * 0.36, 0);
            fgCtx.lineTo(0, r * 0.48);
            fgCtx.lineTo(-r * 0.36, 0);
            fgCtx.closePath();
            fgCtx.fill();
          } else if (p.variant === 1) {
            // Hexágono dourado estilo escudo Geo
            fgCtx.lineWidth = 1.3;
            fgCtx.beginPath();
            for (let i = 0; i < 6; i++) {
              const ang = (i * Math.PI) / 3 - Math.PI / 6;
              const px = Math.cos(ang) * r * 0.9;
              const py = Math.sin(ang) * r * 0.9;
              if (i === 0) fgCtx.moveTo(px, py);
              else fgCtx.lineTo(px, py);
            }
            fgCtx.closePath();
            fgCtx.stroke();
            fgCtx.globalAlpha = alpha * 0.45;
            fgCtx.fill();
          } else {
            // Cristal dourado lapidado 3D
            fgCtx.beginPath();
            fgCtx.moveTo(0, -r);
            fgCtx.lineTo(r * 0.65, -r * 0.15);
            fgCtx.lineTo(r * 0.35, r * 0.95);
            fgCtx.lineTo(-r * 0.5, r * 0.55);
            fgCtx.lineTo(-r * 0.65, -r * 0.35);
            fgCtx.closePath();
            fgCtx.fill();
          }
        } else {
          // ANEMO DIVERSIFICADO: (0) Semente de Dente-de-Leão (Mondstadt!), (1) Folha levada pelo vento, (2) Filete de brisa turquesa
          const r = baseSize * 1.4;
          fgCtx.shadowColor = '#2dd4bf';
          fgCtx.shadowBlur = 8 * p.z;
          if (p.variant === 0) {
            // Semente de Dente-de-Leão (haste + pluma radiante branco-turquesa!)
            fgCtx.strokeStyle = 'rgba(240, 253, 250, 0.9)';
            fgCtx.lineWidth = 1.0;
            fgCtx.beginPath();
            fgCtx.moveTo(0, r * 0.95);
            fgCtx.lineTo(0, -r * 0.25);
            fgCtx.stroke();
            // Semente na base
            fgCtx.fillStyle = '#99f6e4';
            fgCtx.beginPath();
            fgCtx.ellipse(0, r * 0.95, 1.8, 3.2, 0, 0, Math.PI * 2);
            fgCtx.fill();
            // Plumas do dente-de-leão no topo
            for (let i = -3; i <= 3; i++) {
              const ang = -Math.PI / 2 + i * 0.34;
              fgCtx.beginPath();
              fgCtx.moveTo(0, -r * 0.25);
              fgCtx.lineTo(Math.cos(ang) * r * 0.78, -r * 0.25 + Math.sin(ang) * r * 0.78);
              fgCtx.stroke();
            }
          } else if (p.variant === 1) {
            // Folha verde-turquesa voando no vento
            const g = fgCtx.createLinearGradient(-r, 0, r, 0);
            g.addColorStop(0, '#0d9488');
            g.addColorStop(0.5, '#5eead4');
            g.addColorStop(1, '#ccfbf1');
            fgCtx.fillStyle = g;
            fgCtx.beginPath();
            fgCtx.moveTo(-r * 0.95, 0);
            fgCtx.quadraticCurveTo(0, -r * 0.65, r * 0.95, 0);
            fgCtx.quadraticCurveTo(0, r * 0.55, -r * 0.95, 0);
            fgCtx.fill();
          } else {
            // Filete fino de brisa turquesa
            const g = fgCtx.createLinearGradient(-r * 1.4, 0, r * 1.4, 0);
            g.addColorStop(0, 'rgba(94, 234, 212, 0)');
            g.addColorStop(0.5, 'rgba(153, 246, 228, 0.9)');
            g.addColorStop(1, 'rgba(240, 253, 250, 0)');
            fgCtx.strokeStyle = g;
            fgCtx.lineWidth = 1.3 + p.z;
            fgCtx.lineCap = 'round';
            fgCtx.beginPath();
            fgCtx.moveTo(-r * 1.4, 0);
            fgCtx.quadraticCurveTo(0, -r * 0.38, r * 1.4, 0);
            fgCtx.stroke();
          }
        }
        fgCtx.restore();
      }
    };

    const render = (now: number) => {
      if (document.hidden) {
        lastTs = now;
        raf = window.requestAnimationFrame(render);
        return;
      }
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      // Máquina de estados do fade gradual APENAS do elemento (out → troca → in)
      if (phaseRef.current === 'out') {
        fadeRef.current = Math.max(0, fadeRef.current - dt * 2.7);
        if (fadeRef.current <= 0.01) {
          displayedElementRef.current = targetElementRef.current;
          phaseRef.current = 'in';
        }
      } else if (phaseRef.current === 'in') {
        fadeRef.current = Math.min(1, fadeRef.current + dt * 1.9);
        if (fadeRef.current >= 0.999) {
          fadeRef.current = 1;
          phaseRef.current = 'idle';
        }
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(locPos);
      gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

      // Suaviza movimento e decaimento do campo de força do mouse/dedo
      ptr.x += (ptr.targetX - ptr.x) * Math.min(1, dt * 10);
      ptr.y += (ptr.targetY - ptr.y) * Math.min(1, dt * 10);
      ptr.energy = Math.max(0, ptr.energy - dt * 1.15);

      gl.uniform1f(locTime, (now - startTs) / 1000);
      gl.uniform1f(locFade, fadeRef.current * Math.max(0, Math.min(1.5, borderIntRef.current)));
      gl.uniform2f(locRes, canvas.width, canvas.height);
      gl.uniform1f(locEl, ELEMENT_INDEX[displayedElementRef.current]);
      gl.uniform1f(locLight, lightModeRef.current ? 1.0 : 0.0);
      gl.uniform2f(locPtr, ptr.x, ptr.y);
      gl.uniform1f(locPtrEnergy, ptr.energy);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      drawForeground((now - startTs) / 1000, dt);
      raf = window.requestAnimationFrame(render);
    };

    raf = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('resize', syncFgSize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      {/* Camada WebGL 3D Volumétrica restrita às bordas/cantos da tela (centro 100% livre) */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[15] h-full w-full"
      />

      {/* Camada de Primeiro Plano 3D (z-[35]): brasas, bolhas, cristais e folhas passando NA FRENTE dos cards! */}
      <canvas
        ref={fgCanvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[35] h-full w-full"
      />

      {/* Emblema discreto do elemento surgindo no topo durante a troca (sem escurecer a tela!) */}
      {badgeElement && (
        <div
          key={badgeKey}
          className="nx-el-emblem-reveal pointer-events-none fixed left-1/2 top-16 z-[45] flex -translate-x-1/2 items-center gap-2 rounded-full border bg-slate-950/85 px-3.5 py-1.5 shadow-2xl backdrop-blur-md"
          style={{
            borderColor: `${ELEMENT_BADGE_COLOR[badgeElement]}88`,
            boxShadow: `0 0 24px ${ELEMENT_BADGE_COLOR[badgeElement]}55`
          }}
        >
          <ElementIcon
            element={badgeElement}
            className="h-4 w-4"
            color={ELEMENT_BADGE_COLOR[badgeElement]}
          />
          <span
            className="nx-keep-dark-text font-display text-[11px] font-extrabold uppercase tracking-[0.2em]"
            style={{ color: ELEMENT_BADGE_COLOR[badgeElement] }}
          >
            {badgeElement}
          </span>
        </div>
      )}
    </>
  );
}
