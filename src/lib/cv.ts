import {
  getCharacterIdealBuild,
  type BuildRoleCategory,
  type CharacterIdealBuild,
  type StatKey
} from '@/lib/ideal-builds';
import type { ArtifactPiece, ArtifactSubstat, CharacterBuild } from '@/types/nexus';

export interface CvTierInfo {
  label: 'Comum' | 'Bom' | 'Ótimo' | 'Godly' | 'God Roll';
  color: string;
  bgClass: string;
}

export type BuildTier = 'SS' | 'S+' | 'S' | 'A+' | 'A' | 'B' | 'C' | '—';

export type RankingCategory = 'all' | BuildRoleCategory;

export interface RadarAxis {
  label: string;
  key: StatKey;
  value: number;
  raw: string;
  ideal: number;
  targetRaw: string;
  important: boolean;
}

export interface PieceEvaluation {
  piece: ArtifactPiece;
  cv: number;
  rv: number;
  tier: CvTierInfo;
}

export interface BuildEvaluation {
  idealScore: number; // 0-100: proximidade real da build ideal do personagem
  tier: BuildTier;
  tierColor: string;
  qualityLabel: string;
  roleLabel: string;
  idealBuild: CharacterIdealBuild;
  totalCv: number;
  avgCv: number;
  totalRv: number;
  avgRv: number;
  scorePoints: number;
  pieceEvals: PieceEvaluation[];
  weakestPiece: PieceEvaluation | null;
  diagnostics: string[];
  radarAxes: RadarAxis[];
}

export function mapSubstatLabelToKey(label: string, isPercent?: boolean): StatKey | null {
  const key = label.toLowerCase();
  if (key.includes('taxa') || key.includes('crit rate')) return 'critRate';
  if (key.includes('dano cr') || key.includes('crit dmg')) return 'critDmg';
  if (key.includes('recarga') || key.includes('energy') || key.includes('charge')) return 'er';
  if (key.includes('prof') || key.includes('mastery')) return 'em';
  if (key.includes('def')) return isPercent || key.includes('%') ? 'def' : 'def';
  if (key.includes('vida') || key.includes('hp')) return 'hp';
  if (key.includes('atq') || key.includes('atk') || key.includes('attack')) return 'atk';
  return null;
}

/** Max roll value (5★ Genshin) for normalizing Roll Value (RV% estilo Akasha) */
function getMaxRollUnit(label: string, isPercent?: boolean): number {
  const k = label.toLowerCase();
  if (k.includes('taxa') || k.includes('crit rate')) return 3.89;
  if (k.includes('dano cr') || k.includes('crit dmg')) return 7.77;
  if (k.includes('recarga') || k.includes('energy') || k.includes('charge')) return 6.48;
  if (k.includes('prof') || k.includes('mastery')) return 23.31;
  const pct = isPercent || k.includes('%');
  if (k.includes('def')) return pct ? 7.29 : 23.15;
  if (k.includes('vida') || k.includes('hp')) return pct ? 5.83 : 298.75;
  if (k.includes('atq') || k.includes('atk') || k.includes('attack')) return pct ? 5.83 : 19.45;
  return 0;
}

export function calcArtifactCV(substats: ArtifactSubstat[]): number {
  let critRate = 0;
  let critDmg = 0;
  for (const sub of substats) {
    const key = sub.label.toLowerCase();
    if (key.includes('taxa') || key.includes('crit rate')) {
      critRate += sub.value;
    } else if (key.includes('dano') || key.includes('crit dmg')) {
      critDmg += sub.value;
    }
  }
  return Number((critRate * 2 + critDmg).toFixed(1));
}

/** Calcula o Roll Value (RV%) ponderado pelos atributos REALMENTE úteis para este personagem */
export function calcArtifactUsefulRV(
  substats: ArtifactSubstat[],
  idealBuild: CharacterIdealBuild
): number {
  let rv = 0;
  for (const sub of substats) {
    const statKey = mapSubstatLabelToKey(sub.label, sub.isPercent);
    if (!statKey) continue;
    const weight = idealBuild.weights[statKey] ?? 0;
    if (weight <= 0.15) continue;
    const maxUnit = getMaxRollUnit(sub.label, sub.isPercent);
    if (!maxUnit) continue;
    const isFlat =
      (statKey === 'hp' || statKey === 'atk' || statKey === 'def') &&
      !sub.isPercent &&
      !sub.label.includes('%');
    const flatPenalty = isFlat ? 0.35 : 1;
    rv += (sub.value / maxUnit) * 100 * weight * flatPenalty;
  }
  return Math.round(rv);
}

export function getCvTier(cv: number): CvTierInfo {
  if (cv >= 45) {
    return {
      label: 'God Roll',
      color: '#38bdf8',
      bgClass: 'border-sky-400/60 bg-sky-500/20 text-sky-200'
    };
  }
  if (cv >= 36) {
    return {
      label: 'Godly',
      color: '#f59e0b',
      bgClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200'
    };
  }
  if (cv >= 28) {
    return {
      label: 'Ótimo',
      color: '#a855f7',
      bgClass: 'border-purple-400/50 bg-purple-500/20 text-purple-200'
    };
  }
  if (cv >= 18) {
    return {
      label: 'Bom',
      color: '#34d399',
      bgClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
    };
  }
  return {
    label: 'Comum',
    color: '#94a3b8',
    bgClass: 'border-slate-400/30 bg-slate-500/15 text-slate-300'
  };
}

export function getRvTier(rv: number): CvTierInfo {
  if (rv >= 520) {
    return {
      label: 'God Roll',
      color: '#38bdf8',
      bgClass: 'border-sky-400/60 bg-sky-500/20 text-sky-200'
    };
  }
  if (rv >= 410) {
    return {
      label: 'Godly',
      color: '#f59e0b',
      bgClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200'
    };
  }
  if (rv >= 310) {
    return {
      label: 'Ótimo',
      color: '#a855f7',
      bgClass: 'border-purple-400/50 bg-purple-500/20 text-purple-200'
    };
  }
  if (rv >= 210) {
    return {
      label: 'Bom',
      color: '#34d399',
      bgClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
    };
  }
  return {
    label: 'Comum',
    color: '#94a3b8',
    bgClass: 'border-slate-400/30 bg-slate-500/15 text-slate-300'
  };
}

function getTierMeta(score: number, hasData: boolean): {
  tier: BuildTier;
  color: string;
  label: string;
} {
  if (!hasData) return { tier: '—', color: '#94a3b8', label: 'Sem Artefatos' };
  if (score >= 92) return { tier: 'SS', color: '#fbbf24', label: 'Build Ideal' };
  if (score >= 84) return { tier: 'S', color: '#f59e0b', label: 'Pronta pro Meta' };
  if (score >= 74) return { tier: 'A+', color: '#c084fc', label: 'Muito Forte' };
  if (score >= 62) return { tier: 'A', color: '#34d399', label: 'Bem Buildada' };
  if (score >= 46) return { tier: 'B', color: '#f97316', label: 'Em Evolução' };
  return { tier: 'C', color: '#94a3b8', label: 'Inicial' };
}

export function evaluateBuild(
  char: CharacterBuild,
  _category: RankingCategory = 'all'
): BuildEvaluation {
  const idealBuild = getCharacterIdealBuild(char);

  const pieceEvals: PieceEvaluation[] = char.artifacts.map((piece) => {
    const cv = calcArtifactCV(piece.substats);
    const rv = calcArtifactUsefulRV(piece.substats, idealBuild);
    return {
      piece,
      cv,
      rv,
      tier: getRvTier(rv)
    };
  });

  const totalCv = Number(pieceEvals.reduce((acc, item) => acc + item.cv, 0).toFixed(1));
  const avgCv = pieceEvals.length ? Number((totalCv / pieceEvals.length).toFixed(1)) : 0;
  const totalRv = pieceEvals.reduce((acc, item) => acc + item.rv, 0);
  const avgRv = pieceEvals.length ? Math.round(totalRv / pieceEvals.length) : 0;

  let weakestPiece: PieceEvaluation | null = null;
  for (const item of pieceEvals) {
    if (!weakestPiece || item.rv < weakestPiece.rv) {
      weakestPiece = item;
    }
  }

  const s = char.stats;
  const diagnostics: string[] = [];
  let idealScore = 0;

  if (s) {
    const actualMap: Record<StatKey, number> = {
      hp: s.hp,
      atk: s.atk,
      def: s.def,
      critRate: s.critRate,
      critDmg: s.critDmg,
      er: s.er,
      em: s.em
    };

    let weightedSum = 0;
    let totalWeight = 0;
    const hitItems: string[] = [];
    const missingItems: Array<{ gap: number; msg: string }> = [];

    const statNames: Record<StatKey, string> = {
      hp: 'Vida',
      atk: 'ATQ',
      def: 'DEF',
      critRate: 'Taxa Crítica',
      critDmg: 'Dano Crítico',
      er: 'Recarga',
      em: 'Proficiência'
    };

    const formatStat = (k: StatKey, v: number) => {
      if (k === 'critRate' || k === 'critDmg' || k === 'er') return `${Number(v.toFixed(1))}%`;
      return Math.round(v).toLocaleString('pt-BR');
    };

    (Object.keys(idealBuild.targets) as StatKey[]).forEach((k) => {
      const target = idealBuild.targets[k];
      const w = idealBuild.weights[k];
      if (!target || w <= 0) return;

      const actual = actualMap[k];
      // Progresso suave até 1.08 (recompensa leve por passar do ideal sem estourar)
      const ratio = Math.min(1.08, actual / target);
      weightedSum += ratio * w;
      totalWeight += w;

      if (actual >= target) {
        hitItems.push(`${statNames[k]} (${formatStat(k, actual)}) atingiu a meta ideal (${formatStat(k, target)})`);
      } else if (actual >= target * 0.96) {
        hitItems.push(`${statNames[k]} (${formatStat(k, actual)}) está quase na meta ideal (${formatStat(k, target)})`);
      } else {
        const diff = target - actual;
        missingItems.push({
          gap: (target - actual) / target,
          msg: `Falta +${formatStat(k, diff)} de ${statNames[k]} para fechar a meta ideal (${formatStat(k, target)})`
        });
      }
    });

    const statCompletion = totalWeight > 0 ? Math.min(100, (weightedSum / totalWeight) * 100) : 0;
    // Bônus de consistência de artefatos (nível +20 / 5 peças / RV útil)
    const artifactFactor =
      pieceEvals.length >= 5 ? Math.min(100, (totalRv / 1950) * 100) : (pieceEvals.length / 5) * 40;
    const levelFactor = Math.min(100, (char.level / 90) * 100);

    idealScore = Math.max(
      1,
      Math.min(100, Math.round(statCompletion * 0.68 + artifactFactor * 0.24 + levelFactor * 0.08))
    );

    if (hitItems.length > 0) diagnostics.push(`✓ ${hitItems[0]}`);
    missingItems
      .sort((a, b) => b.gap - a.gap)
      .slice(0, 2)
      .forEach((m) => diagnostics.push(`→ ${m.msg}`));
  }

  const hasData = Boolean(s && (pieceEvals.length > 0 || char.level >= 20));
  const tierMeta = getTierMeta(idealScore, hasData);

  // Calibração REAL do Radar (cada eixo escalado pelo alvo do personagem ou escala natural;
  // atributos irrelevantes ficam BAIXOS no polígono ideal — nunca "tudo médio"!)
  const clampRadar = (v: number) => Math.max(12, Math.min(100, Math.round(v)));
  const axisCaps: Record<StatKey, number> = {
    hp: Math.max(42000, (idealBuild.targets.hp || 0) * 1.18),
    atk: Math.max(2600, (idealBuild.targets.atk || 0) * 1.18),
    def: Math.max(2600, (idealBuild.targets.def || 0) * 1.18),
    critRate: 95,
    critDmg: 265,
    er: Math.max(240, (idealBuild.targets.er || 0) * 1.12),
    em: Math.max(400, (idealBuild.targets.em || 0) * 1.15)
  };

  const makeAxis = (
    key: StatKey,
    label: string,
    actual: number,
    raw: string,
    fmtTarget: (v: number) => string
  ): RadarAxis => {
    const target = idealBuild.targets[key];
    const important = (idealBuild.weights[key] ?? 0) >= 0.35;
    const cap = axisCaps[key];
    // Se o atributo tem meta ideal, a meta ideal fica em ~82% do raio e o valor real escala em relação a ela!
    const idealPos = target ? clampRadar((target / cap) * 100) : 18;
    const actualPos = clampRadar((actual / cap) * 100);
    return {
      key,
      label,
      value: actualPos,
      raw,
      ideal: idealPos,
      targetRaw: target ? fmtTarget(target) : 'Não prioritário',
      important
    };
  };

  const radarAxes: RadarAxis[] = s
    ? [
        makeAxis('hp', 'Vida', s.hp, s.hp.toLocaleString('pt-BR'), (v) => v.toLocaleString('pt-BR')),
        makeAxis('atk', 'ATQ', s.atk, s.atk.toLocaleString('pt-BR'), (v) => v.toLocaleString('pt-BR')),
        makeAxis('def', 'DEF', s.def, s.def.toLocaleString('pt-BR'), (v) => v.toLocaleString('pt-BR')),
        makeAxis('critRate', 'Taxa', s.critRate, `${s.critRate}%`, (v) => `${v}%`),
        makeAxis('critDmg', 'Dano', s.critDmg, `${s.critDmg}%`, (v) => `${v}%`),
        makeAxis('er', 'Recarga', s.er, `${s.er}%`, (v) => `${v}%`),
        makeAxis('em', 'Prof.', s.em, String(s.em), (v) => String(v))
      ]
    : [];

  return {
    idealScore,
    tier: tierMeta.tier,
    tierColor: tierMeta.color,
    qualityLabel: tierMeta.label,
    roleLabel: idealBuild.roleLabel,
    idealBuild,
    totalCv,
    avgCv,
    totalRv,
    avgRv,
    scorePoints: idealScore,
    pieceEvals,
    weakestPiece,
    diagnostics,
    radarAxes
  };
}
