'use client';

import type { RadarAxis } from '@/lib/cv';

interface RadarChartProps {
  axes: RadarAxis[];
  color: string;
}

/**
 * Gráfico Radar Calibrado pela Build Ideal de Cada Personagem:
 * - Polígono tracejado dourado: Meta Ideal REAL da função deste personagem
 *   (sem piso artificial de 45% — atributos irrelevantes ficam baixos de verdade!)
 * - Polígono colorido: Sua Build Atual
 * - Vértices verdes = atingiu/superou a meta ideal; vértices âmbar = abaixo da meta;
 *   vértices cinzas = atributo não prioritário para o kit.
 */
export function RadarChart({ axes, color }: RadarChartProps) {
  const size = 236;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 74;
  const total = Math.max(1, axes.length);

  const getPoint = (index: number, ratio: number) => {
    const angle = (Math.PI * 2 * index) / total - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio
    };
  };

  const rings = [0.25, 0.5, 0.75, 1];

  // Sem piso artificial de 45% — permite 0.16..0.95 para refletir a forma real do personagem!
  const idealPoints = axes
    .map((axis, idx) => {
      const idealRatio = Math.max(0.16, Math.min(0.96, (axis.ideal ?? 20) / 100));
      const pt = getPoint(idx, idealRatio);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const dataPoints = axes
    .map((axis, idx) => {
      const pt = getPoint(idx, Math.max(0.12, Math.min(1, axis.value / 100)));
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="relative flex flex-col items-center justify-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-52 w-52 overflow-visible"
        role="img"
        aria-label="Gráfico radar comparando sua build atual com a build ideal deste personagem"
      >
        <defs>
          <radialGradient id="nxRadarGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={color} stopOpacity="0.48" />
            <stop offset="100%" stopColor={color} stopOpacity="0.12" />
          </radialGradient>
        </defs>

        {rings.map((r) => {
          const pts = axes
            .map((_, idx) => {
              const p = getPoint(idx, r);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={r}
              points={pts}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth={r === 1 ? 1.2 : 0.85}
            />
          );
        })}

        {axes.map((axis, idx) => {
          const edge = getPoint(idx, 1);
          return (
            <line
              key={axis.label}
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              stroke={axis.important ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)'}
              strokeWidth={axis.important ? 1.1 : 0.8}
            />
          );
        })}

        {/* Polígono da Meta Ideal específica deste personagem */}
        <polygon
          points={idealPoints}
          fill="rgba(253, 224, 71, 0.08)"
          stroke="rgba(253, 230, 138, 0.9)"
          strokeWidth={1.7}
          strokeDasharray="4 3"
        />

        {/* Polígono da Sua Build Atual */}
        <polygon
          points={dataPoints}
          fill="url(#nxRadarGlow)"
          stroke={color}
          strokeWidth={2.2}
        />

        {/* Pontos nos vértices com status real */}
        {axes.map((axis, idx) => {
          const aboveIdeal = axis.value >= axis.ideal * 0.95;
          const pt = getPoint(idx, Math.max(0.12, Math.min(1, axis.value / 100)));
          const dotColor = !axis.important
            ? '#64748b'
            : aboveIdeal
              ? '#4ade80'
              : '#fbbf24';
          return (
            <circle
              key={axis.label}
              cx={pt.x}
              cy={pt.y}
              r={axis.important ? 4 : 2.8}
              fill={dotColor}
              stroke="#070b14"
              strokeWidth={1.3}
            >
              <title>{`${axis.label}: ${axis.raw} · Meta Ideal: ${axis.targetRaw}`}</title>
            </circle>
          );
        })}

        {/* Rótulos nítidos (destacando os atributos prioritários do personagem) */}
        {axes.map((axis, idx) => {
          const labelPt = getPoint(idx, 1.24);
          return (
            <text
              key={axis.label}
              x={labelPt.x}
              y={labelPt.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={axis.important ? '#f8fafc' : 'rgba(203, 213, 225, 0.5)'}
              style={{
                fontSize: axis.important ? '10.5px' : '9.5px',
                fontWeight: axis.important ? 700 : 500
              }}
            >
              {axis.label}
            </text>
          );
        })}
      </svg>

      <div className="mt-1 flex items-center gap-3 text-[10px] font-medium text-slate-200">
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: color }}
          />
          Sua Build
        </span>
        <span className="flex items-center gap-1.5 text-amber-200">
          <span className="inline-block h-0 w-3 border-t-2 border-dashed border-amber-300" />
          Build Ideal
        </span>
      </div>
    </div>
  );
}
