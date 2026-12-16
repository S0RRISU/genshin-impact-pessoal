import type { CharacterBuild } from '@/types/nexus';

export type BuildRoleCategory = 'dps' | 'subdps' | 'support' | 'reaction';
export type StatKey = 'hp' | 'atk' | 'def' | 'critRate' | 'critDmg' | 'er' | 'em';

export interface CharacterIdealBuild {
  roleLabel: string;
  category: BuildRoleCategory;
  primaryStatLabel: string;
  scalingStat: StatKey;
  /** Metas reais de endgame para este personagem (null = atributo irrelevante para o kit) */
  targets: Partial<Record<StatKey, number>>;
  /** Pesos de 0 a 1 usados no Índice de Build Ideal e no Roll Value útil (RV%) */
  weights: Record<StatKey, number>;
  /** Lista de substats destacados em artefatos deste personagem */
  usefulSubstats: StatKey[];
  recommendedSets: string[];
  recommendedMainStats: {
    sands: string;
    goblet: string;
    circlet: string;
  };
  tip: string;
}

const PROFILES: Array<{ match: RegExp; build: CharacterIdealBuild }> = [
  // ===================== NOD-KRAI & META RECENTE =====================
  {
    match: /zibai/,
    build: {
      roleLabel: 'Main DPS · Escala em DEF & Cristalização Lunar',
      category: 'dps',
      primaryStatLabel: 'DEF & Crítico',
      scalingStat: 'def',
      targets: { def: 2200, critRate: 62, critDmg: 210, em: 140, er: 115 },
      weights: { hp: 0, atk: 0, def: 1.0, critRate: 1.0, critDmg: 1.0, er: 0.35, em: 0.65 },
      usefulSubstats: ['def', 'critRate', 'critDmg', 'em', 'er'],
      recommendedSets: ['Noite da Revelação do Céu (4p)', 'Casca de Sonhos Opulentos (4p)'],
      recommendedMainStats: { sands: 'DEF%', goblet: 'DEF% / Dano Geo', circlet: 'Dano Crítico / Taxa' },
      tip: 'Zibai escala totalmente em DEF + Crítico (+ Proficiência para Cristalização Lunar); ATQ não importa.'
    }
  },
  {
    match: /columbina/,
    build: {
      roleLabel: 'Sub-DPS / Buffer · Escala em Vida (HP) & Crítico',
      category: 'subdps',
      primaryStatLabel: 'Vida & Crítico',
      scalingStat: 'hp',
      targets: { hp: 35000, critRate: 75, critDmg: 170, er: 145, em: 100 },
      weights: { hp: 1.0, atk: 0, def: 0, critRate: 1.0, critDmg: 0.95, er: 0.75, em: 0.35 },
      usefulSubstats: ['hp', 'critRate', 'critDmg', 'er', 'em'],
      recommendedSets: ['Trupe Dourada (4p)', 'Noite da Revelação do Céu (4p)'],
      recommendedMainStats: { sands: 'Vida% / Recarga', goblet: 'Vida% / Dano Hydro', circlet: 'Taxa / Dano Crítico' },
      tip: 'Priorize 35k+ de Vida com Recarga estável e bom equilíbrio de Crítico.'
    }
  },
  {
    match: /nefer/,
    build: {
      roleLabel: 'Main DPS Dendro · Proficiência & Crítico',
      category: 'reaction',
      primaryStatLabel: 'Prof. & Crítico',
      scalingStat: 'em',
      targets: { em: 420, atk: 1500, critRate: 70, critDmg: 185, er: 120 },
      weights: { hp: 0, atk: 0.4, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.4, em: 1.0 },
      usefulSubstats: ['em', 'critRate', 'critDmg', 'er', 'atk'],
      recommendedSets: ['Noite da Revelação do Céu (4p)', 'Sonhos Dourados (4p)'],
      recommendedMainStats: { sands: 'Proficiência', goblet: 'Prof. / Dano Dendro', circlet: 'Dano Crítico / Taxa' },
      tip: 'Proficiência Elemental e Crítico são o coração do dano de reação da Nefer.'
    }
  },
  {
    match: /flins/,
    build: {
      roleLabel: 'Main DPS Electro · ATQ, Proficiência & Crítico',
      category: 'dps',
      primaryStatLabel: 'ATQ & Crítico',
      scalingStat: 'atk',
      targets: { atk: 2000, critRate: 70, critDmg: 210, em: 160, er: 125 },
      weights: { hp: 0, atk: 0.9, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.45, em: 0.65 },
      usefulSubstats: ['atk', 'critRate', 'critDmg', 'em', 'er'],
      recommendedSets: ['Noite da Revelação do Céu (4p)', 'Sonhos Dourados (4p)'],
      recommendedMainStats: { sands: 'ATQ% / Prof.', goblet: 'ATQ% / Dano Electro', circlet: 'Dano Crítico / Taxa' },
      tip: 'Combine ATQ sólido, 70%+ de Taxa efetiva e Proficiência para maximizar Carga Lunar.'
    }
  },
  {
    match: /lauma/,
    build: {
      roleLabel: 'Suporte / Sub-DPS Dendro · Proficiência & Recarga',
      category: 'reaction',
      primaryStatLabel: 'Prof. & Recarga',
      scalingStat: 'em',
      targets: { em: 750, er: 165, critRate: 50, critDmg: 120 },
      weights: { hp: 0.15, atk: 0.2, def: 0, critRate: 0.55, critDmg: 0.5, er: 0.9, em: 1.0 },
      usefulSubstats: ['em', 'er', 'critRate', 'critDmg'],
      recommendedSets: ['Memórias da Floresta (4p)', 'Sonhos Dourados (4p)'],
      recommendedMainStats: { sands: 'Prof. / Recarga', goblet: 'Proficiência', circlet: 'Prof. / Crítico' },
      tip: 'Garanta alta Proficiência Elemental e Recarga suficiente para o Supremo a cada rotação.'
    }
  },
  {
    match: /skirk/,
    build: {
      roleLabel: 'Main DPS Cryo · ATQ & Crítico Puro',
      category: 'dps',
      primaryStatLabel: 'ATQ & Crítico',
      scalingStat: 'atk',
      targets: { atk: 2150, critRate: 78, critDmg: 215 },
      weights: { hp: 0, atk: 0.95, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.15, em: 0 },
      usefulSubstats: ['atk', 'critRate', 'critDmg'],
      recommendedSets: ['Final das Galerias Profundas (4p)', 'Caçador das Sombras (4p)'],
      recommendedMainStats: { sands: 'ATQ%', goblet: 'Dano Cryo / ATQ%', circlet: 'Dano Crítico / Taxa' },
      tip: 'Skirk foca em ATQ% + Crítico alto (não depende de Recarga de Energia nem Proficiência).'
    }
  },
  {
    match: /escoffier/,
    build: {
      roleLabel: 'Sub-DPS & Healer Cryo · ATQ, Crítico & Recarga',
      category: 'subdps',
      primaryStatLabel: 'ATQ & Crítico',
      scalingStat: 'atk',
      targets: { atk: 2000, critRate: 75, critDmg: 175, er: 145 },
      weights: { hp: 0, atk: 0.95, def: 0, critRate: 0.95, critDmg: 0.9, er: 0.85, em: 0 },
      usefulSubstats: ['atk', 'critRate', 'critDmg', 'er'],
      recommendedSets: ['Trupe Dourada (4p)', 'Antigo Ritual Real (4p)'],
      recommendedMainStats: { sands: 'ATQ% / Recarga', goblet: 'Dano Cryo / ATQ%', circlet: 'Taxa / Dano Crítico' },
      tip: 'ATQ alto impulsiona tanto o dano off-field quanto a cura da Escoffier.'
    }
  },
  {
    match: /ineffa/,
    build: {
      roleLabel: 'Sub-DPS & Escudo Electro · ATQ, Prof. & Crítico',
      category: 'subdps',
      primaryStatLabel: 'ATQ & Crítico',
      scalingStat: 'atk',
      targets: { atk: 2050, critRate: 70, critDmg: 185, em: 160, er: 130 },
      weights: { hp: 0, atk: 0.95, def: 0, critRate: 1.0, critDmg: 0.95, er: 0.55, em: 0.7 },
      usefulSubstats: ['atk', 'critRate', 'critDmg', 'em', 'er'],
      recommendedSets: ['Trupe Dourada (4p)', 'Sonhos Dourados (4p)'],
      recommendedMainStats: { sands: 'ATQ%', goblet: 'ATQ% / Dano Electro', circlet: 'Taxa / Dano Crítico' },
      tip: 'ATQ fortalece escudo e dano; Proficiência e Crítico elevam suas reações Electro.'
    }
  },
  {
    match: /mavuika/,
    build: {
      roleLabel: 'Main DPS / Sub-DPS Pyro · ATQ, Prof. & Crítico',
      category: 'dps',
      primaryStatLabel: 'ATQ & Crítico',
      scalingStat: 'atk',
      targets: { atk: 2100, critRate: 58, critDmg: 215, em: 180 },
      weights: { hp: 0, atk: 0.95, def: 0, critRate: 1.0, critDmg: 1.0, er: 0, em: 0.85 },
      usefulSubstats: ['atk', 'critRate', 'critDmg', 'em'],
      recommendedSets: ['Códice de Obsidiana (4p)', 'Pergaminho do Herói da Cidade das Cinzas (4p)'],
      recommendedMainStats: { sands: 'ATQ% / Prof.', goblet: 'Dano Pyro', circlet: 'Dano Crítico' },
      tip: 'Com Códice de Obsidiana (+40% Taxa), 55–60% Taxa base já garante quase 100% de crítico; foque em Dano Crítico, ATQ e Prof. (Recarga não serve nela).'
    }
  },
  {
    match: /varesa/,
    build: {
      roleLabel: 'Main DPS Electro (Imersivo) · ATQ & Crítico',
      category: 'dps',
      primaryStatLabel: 'ATQ & Crítico',
      scalingStat: 'atk',
      targets: { atk: 2100, critRate: 80, critDmg: 205, er: 120 },
      weights: { hp: 0, atk: 0.9, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.45, em: 0.2 },
      usefulSubstats: ['atk', 'critRate', 'critDmg', 'er'],
      recommendedSets: ['Juramento da Longa Noite (4p)', 'Códice de Obsidiana (4p)'],
      recommendedMainStats: { sands: 'ATQ%', goblet: 'Dano Electro', circlet: 'Dano Crítico / Taxa' },
      tip: 'Foque em Taxa/Dano Crítico alto e ATQ% para maximizar os ataques imersivos.'
    }
  },
  {
    match: /xilonen/,
    build: {
      roleLabel: 'Suporte & Shredder Geo · DEF & Recarga',
      category: 'support',
      primaryStatLabel: 'DEF & Recarga',
      scalingStat: 'def',
      targets: { def: 2800, er: 170 },
      weights: { hp: 0, atk: 0, def: 1.0, critRate: 0.35, critDmg: 0.1, er: 1.0, em: 0 },
      usefulSubstats: ['def', 'er', 'critRate'],
      recommendedSets: ['Pergaminho do Herói da Cidade das Cinzas (4p)'],
      recommendedMainStats: { sands: 'DEF% / Recarga', goblet: 'DEF%', circlet: 'DEF% / Bônus de Cura / Taxa (Favonius)' },
      tip: 'Xilonen suporte precisa de DEF alta (cura/passiva) e Recarga; Taxa só importa se usar Espada de Favonius.'
    }
  },
  {
    match: /citlali/,
    build: {
      roleLabel: 'Suporte Cryo & Escudo · Proficiência & Recarga',
      category: 'support',
      primaryStatLabel: 'Prof. & Recarga',
      scalingStat: 'em',
      targets: { em: 800, er: 175 },
      weights: { hp: 0, atk: 0.15, def: 0, critRate: 0.3, critDmg: 0.25, er: 1.0, em: 1.0 },
      usefulSubstats: ['em', 'er', 'critRate'],
      recommendedSets: ['Pergaminho do Herói da Cidade das Cinzas (4p)', 'Millelith Firmes (4p)'],
      recommendedMainStats: { sands: 'Prof. / Recarga', goblet: 'Proficiência', circlet: 'Proficiência' },
      tip: 'Escudo e dano da Citlali escalam em Proficiência Elemental; mantenha Recarga alta para o Supremo.'
    }
  },
  {
    match: /arlecchino/,
    build: {
      roleLabel: 'Main DPS Pyro · ATQ, Crítico & Proficiência',
      category: 'dps',
      primaryStatLabel: 'ATQ & Crítico',
      scalingStat: 'atk',
      targets: { atk: 2200, critRate: 80, critDmg: 210, em: 120 },
      weights: { hp: 0, atk: 0.95, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.15, em: 0.55 },
      usefulSubstats: ['atk', 'critRate', 'critDmg', 'em'],
      recommendedSets: ['Fragmento da Harmonia Fantástica (4p)', 'Último Juramento do Gladiador (4p)'],
      recommendedMainStats: { sands: 'ATQ%', goblet: 'Dano Pyro / ATQ%', circlet: 'Taxa / Dano Crítico' },
      tip: 'Busque 80%+ de Taxa Crítica para consistência no Contrato de Vida e bom ATQ.'
    }
  },

  // ===================== ESCALA EM VIDA (HP) =====================
  {
    match: /furina/,
    build: {
      roleLabel: 'Sub-DPS & Buffer Hydro · Vida (HP), Recarga & Crítico',
      category: 'subdps',
      primaryStatLabel: 'Vida & Recarga',
      scalingStat: 'hp',
      targets: { hp: 38000, critRate: 70, critDmg: 165, er: 165 },
      weights: { hp: 1.0, atk: 0, def: 0, critRate: 0.95, critDmg: 0.9, er: 0.95, em: 0 },
      usefulSubstats: ['hp', 'er', 'critRate', 'critDmg'],
      recommendedSets: ['Trupe Dourada (4p)'],
      recommendedMainStats: { sands: 'Vida% / Recarga', goblet: 'Vida% / Dano Hydro', circlet: 'Taxa / Dano Crítico' },
      tip: 'Furina escala 100% em Vida (ideal ~38k–40k) + Recarga para ultar sempre; ATQ é inútil nela.'
    }
  },
  {
    match: /neuvillette/,
    build: {
      roleLabel: 'Main DPS Hydro · Vida (HP) & Crítico',
      category: 'dps',
      primaryStatLabel: 'Vida & Crítico',
      scalingStat: 'hp',
      targets: { hp: 38000, critRate: 60, critDmg: 230, er: 120 },
      weights: { hp: 1.0, atk: 0, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.45, em: 0 },
      usefulSubstats: ['hp', 'critRate', 'critDmg', 'er'],
      recommendedSets: ['Caçador das Sombras (4p)'],
      recommendedMainStats: { sands: 'Vida%', goblet: 'Dano Hydro / Vida%', circlet: 'Dano Crítico / Vida%' },
      tip: 'Com Caçador das Sombras (+36% Taxa), 55–64% de Taxa base já fecha quase 100% de crítico; empilhe Vida e Dano Crítico.'
    }
  },
  {
    match: /yelan/,
    build: {
      roleLabel: 'Sub-DPS Hydro · Vida (HP), Recarga & Crítico',
      category: 'subdps',
      primaryStatLabel: 'Vida & Crítico',
      scalingStat: 'hp',
      targets: { hp: 32000, critRate: 72, critDmg: 185, er: 165 },
      weights: { hp: 1.0, atk: 0, def: 0, critRate: 1.0, critDmg: 0.95, er: 0.9, em: 0 },
      usefulSubstats: ['hp', 'critRate', 'critDmg', 'er'],
      recommendedSets: ['Selo da Insulação (4p)'],
      recommendedMainStats: { sands: 'Vida% / Recarga', goblet: 'Dano Hydro', circlet: 'Taxa / Dano Crítico' },
      tip: 'Yelan não usa ATQ — tudo escala em Vida Máxima, Crítico e Recarga para o Selo da Insulação.'
    }
  },
  {
    match: /hu tao|hutao/,
    build: {
      roleLabel: 'Main DPS Pyro (Vaporizar) · Vida, Prof. & Crítico',
      category: 'dps',
      primaryStatLabel: 'Vida, Prof. & Crítico',
      scalingStat: 'hp',
      targets: { hp: 31000, em: 220, critRate: 75, critDmg: 210 },
      weights: { hp: 0.95, atk: 0.2, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.15, em: 0.9 },
      usefulSubstats: ['hp', 'em', 'critRate', 'critDmg'],
      recommendedSets: ['Bruxa das Chamas Carmesim (4p)', 'Caçador das Sombras (4p)'],
      recommendedMainStats: { sands: 'Prof. / Vida%', goblet: 'Dano Pyro', circlet: 'Taxa / Dano Crítico' },
      tip: 'Vida% converte em ATQ; mantenha 200+ de Proficiência e Taxa acima de 75%.'
    }
  },
  {
    match: /mualani/,
    build: {
      roleLabel: 'Main DPS Hydro (Vaporizar) · Vida, Prof. & Crítico',
      category: 'dps',
      primaryStatLabel: 'Vida & Crítico',
      scalingStat: 'hp',
      targets: { hp: 35000, em: 200, critRate: 58, critDmg: 220 },
      weights: { hp: 1.0, atk: 0, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.1, em: 0.9 },
      usefulSubstats: ['hp', 'em', 'critRate', 'critDmg'],
      recommendedSets: ['Códice de Obsidiana (4p)'],
      recommendedMainStats: { sands: 'Vida% / Prof.', goblet: 'Dano Hydro', circlet: 'Dano Crítico / Vida%' },
      tip: 'Com Códice de Obsidiana, 55–60% de Taxa fecha 95–100% em combate.'
    }
  },
  {
    match: /zhongli/,
    build: {
      roleLabel: 'Suporte Escudo Geo · Vida Máxima (HP)',
      category: 'support',
      primaryStatLabel: 'Vida Máxima',
      scalingStat: 'hp',
      targets: { hp: 48000, er: 125 },
      weights: { hp: 1.0, atk: 0.1, def: 0, critRate: 0.3, critDmg: 0.15, er: 0.45, em: 0 },
      usefulSubstats: ['hp', 'er', 'critRate'],
      recommendedSets: ['Millelith Firmes (4p)', 'Pedra Arcaica (4p)'],
      recommendedMainStats: { sands: 'Vida%', goblet: 'Vida%', circlet: 'Vida%' },
      tip: 'O escudo do Zhongli escala 100% em Vida — 45k–50k+ de Vida é o padrão de elite.'
    }
  },
  {
    match: /kokomi/,
    build: {
      roleLabel: 'Healer & Aplicadora Hydro · Vida & Recarga',
      category: 'support',
      primaryStatLabel: 'Vida & Recarga',
      scalingStat: 'hp',
      targets: { hp: 38000, er: 165 },
      weights: { hp: 1.0, atk: 0.15, def: 0, critRate: 0, critDmg: 0, er: 0.9, em: 0.35 },
      usefulSubstats: ['hp', 'er', 'em'],
      recommendedSets: ['Concha Tingida pelo Mar (4p)', 'Millelith Firmes (4p)'],
      recommendedMainStats: { sands: 'Vida% / Recarga', goblet: 'Vida% / Dano Hydro', circlet: 'Bônus de Cura' },
      tip: 'Kokomi tem -100% Taxa Crítica passiva — ignore Crítico e foque em Vida% e Recarga.'
    }
  },
  {
    match: /chevreuse/,
    build: {
      roleLabel: 'Buffer Sobrecarga · Vida 40k & Recarga',
      category: 'support',
      primaryStatLabel: 'Vida 40k',
      scalingStat: 'hp',
      targets: { hp: 40000, er: 150 },
      weights: { hp: 1.0, atk: 0, def: 0, critRate: 0.25, critDmg: 0, er: 0.75, em: 0 },
      usefulSubstats: ['hp', 'er', 'critRate'],
      recommendedSets: ['Antigo Ritual Real (4p)', 'Canção dos Dias Passados (4p)'],
      recommendedMainStats: { sands: 'Vida%', goblet: 'Vida%', circlet: 'Vida% / Bônus de Cura' },
      tip: 'Bater 40.000 de Vida maximiza o buff de +40% ATQ da passiva da Chevreuse.'
    }
  },
  {
    match: /nilou|baizhu|sigewinne|layla|diona|barbara|yaoyao|kirara|candace|dehya|dahlia/,
    build: {
      roleLabel: 'Suporte / Utilidade · Escala em Vida (HP) & Recarga',
      category: 'support',
      primaryStatLabel: 'Vida & Recarga',
      scalingStat: 'hp',
      targets: { hp: 36000, er: 170 },
      weights: { hp: 1.0, atk: 0.1, def: 0, critRate: 0.25, critDmg: 0.1, er: 0.9, em: 0.25 },
      usefulSubstats: ['hp', 'er', 'em'],
      recommendedSets: ['Millelith Firmes (4p)', 'Antigo Ritual Real (4p)'],
      recommendedMainStats: { sands: 'Vida% / Recarga', goblet: 'Vida%', circlet: 'Vida% / Cura' },
      tip: 'Foque em Vida alta para escudo/cura e Recarga estável para manter a rotação.'
    }
  },

  // ===================== ESCALA EM DEF =====================
  {
    match: /itto|chiori|albedo|noelle/,
    build: {
      roleLabel: 'DPS / Sub-DPS Geo · DEF & Crítico',
      category: 'dps',
      primaryStatLabel: 'DEF & Crítico',
      scalingStat: 'def',
      targets: { def: 2300, critRate: 75, critDmg: 190, er: 125 },
      weights: { hp: 0, atk: 0.15, def: 1.0, critRate: 1.0, critDmg: 1.0, er: 0.45, em: 0 },
      usefulSubstats: ['def', 'critRate', 'critDmg', 'er'],
      recommendedSets: ['Casca de Sonhos Opulentos (4p)', 'Trupe Dourada (4p)'],
      recommendedMainStats: { sands: 'DEF%', goblet: 'Dano Geo', circlet: 'Taxa / Dano Crítico' },
      tip: 'DEF é o atributo primário de dano; combine com boa proporção 1:2 de Crítico.'
    }
  },
  {
    match: /gorou|yun jin|yunjin|kachina|illuga/,
    build: {
      roleLabel: 'Suporte Geo · DEF & Recarga',
      category: 'support',
      primaryStatLabel: 'DEF & Recarga',
      scalingStat: 'def',
      targets: { def: 2300, er: 195 },
      weights: { hp: 0, atk: 0, def: 1.0, critRate: 0.35, critDmg: 0.1, er: 1.0, em: 0 },
      usefulSubstats: ['def', 'er', 'critRate'],
      recommendedSets: ['Casca de Sonhos Opulentos (4p)', 'Pergaminho do Herói (4p)'],
      recommendedMainStats: { sands: 'DEF% / Recarga', goblet: 'DEF%', circlet: 'DEF% / Taxa (Favonius)' },
      tip: 'Garanta Recarga próxima de 200% e máxima DEF para escalar buffs.'
    }
  },

  // ===================== PROFICIÊNCIA / REAÇÃO (EM) =====================
  {
    match: /kazuha/,
    build: {
      roleLabel: 'Suporte Anemo (VV) · Proficiência & Recarga',
      category: 'support',
      primaryStatLabel: 'Prof. & Recarga',
      scalingStat: 'em',
      targets: { em: 880, er: 165 },
      weights: { hp: 0, atk: 0.15, def: 0, critRate: 0.2, critDmg: 0.1, er: 0.95, em: 1.0 },
      usefulSubstats: ['em', 'er', 'critRate'],
      recommendedSets: ['Sombra Verde (4p)'],
      recommendedMainStats: { sands: 'Prof. / Recarga', goblet: 'Proficiência', circlet: 'Proficiência' },
      tip: 'Kazuha precisa de 850–1000 de Proficiência (buffa +34–40% de dano elemental) e ~165% de Recarga — Crítico não faz diferença.'
    }
  },
  {
    match: /nahida/,
    build: {
      roleLabel: 'Sub-DPS & Buffer Dendro · Proficiência & Crítico',
      category: 'reaction',
      primaryStatLabel: 'Prof. & Crítico',
      scalingStat: 'em',
      targets: { em: 750, critRate: 58, critDmg: 145, er: 125 },
      weights: { hp: 0, atk: 0.25, def: 0, critRate: 0.9, critDmg: 0.85, er: 0.45, em: 1.0 },
      usefulSubstats: ['em', 'critRate', 'critDmg', 'er'],
      recommendedSets: ['Memórias da Floresta (4p)', 'Sonhos Dourados (4p)'],
      recommendedMainStats: { sands: 'Proficiência', goblet: 'Prof. / Dano Dendro', circlet: 'Prof. / Crítico' },
      tip: 'Proficiência alta dá até +24% Taxa e +80% Dano na passiva da Nahida.'
    }
  },
  {
    match: /sucrose|mizuki|kuki|shinobu|lan yan/,
    build: {
      roleLabel: 'Driver / Reação · Proficiência Máxima & Recarga',
      category: 'reaction',
      primaryStatLabel: 'Proficiência',
      scalingStat: 'em',
      targets: { em: 820, er: 150 },
      weights: { hp: 0.35, atk: 0.15, def: 0, critRate: 0.1, critDmg: 0.1, er: 0.75, em: 1.0 },
      usefulSubstats: ['em', 'er', 'hp'],
      recommendedSets: ['Sombra Verde (4p)', 'Flor do Paraíso Perdido (4p)', 'Sonhos Dourados (4p)'],
      recommendedMainStats: { sands: 'Proficiência', goblet: 'Proficiência', circlet: 'Proficiência' },
      tip: 'Empilhe Proficiência Elemental nas 3 peças principais; Crítico quase não afeta Redemoinho/Superflorescimento.'
    }
  },
  {
    match: /alhaitham|tighnari|cyno|yae|sethos|gaming|diluc|xiangling/,
    build: {
      roleLabel: 'DPS de Reação · Crítico, Proficiência & ATQ',
      category: 'reaction',
      primaryStatLabel: 'Crítico & Prof.',
      scalingStat: 'em',
      targets: { atk: 1650, em: 260, critRate: 75, critDmg: 190, er: 135 },
      weights: { hp: 0, atk: 0.65, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.6, em: 0.9 },
      usefulSubstats: ['critRate', 'critDmg', 'em', 'atk', 'er'],
      recommendedSets: ['Sonhos Dourados (4p)', 'Selo da Insulação (4p)', 'Bruxa das Chamas (4p)'],
      recommendedMainStats: { sands: 'Prof. / ATQ%', goblet: 'Dano Elemental', circlet: 'Taxa / Dano Crítico' },
      tip: 'Combine 200–300 de Proficiência com proporção sólida de Crítico e Recarga suficiente.'
    }
  },

  // ===================== SUPORTES / BUFFERS / BATERIAS =====================
  {
    match: /bennett/,
    build: {
      roleLabel: 'Buffer & Healer Pyro · Recarga Alta & Vida',
      category: 'support',
      primaryStatLabel: 'Recarga & Vida',
      scalingStat: 'er',
      targets: { er: 225, hp: 24000 },
      weights: { hp: 0.85, atk: 0.15, def: 0, critRate: 0.15, critDmg: 0.1, er: 1.0, em: 0 },
      usefulSubstats: ['er', 'hp'],
      recommendedSets: ['Antigo Ritual Real (4p)'],
      recommendedMainStats: { sands: 'Recarga / Vida%', goblet: 'Vida%', circlet: 'Bônus de Cura / Vida%' },
      tip: 'O buff de ATQ do Bennett depende SÓ do ATQ Base dele + Espada (não dos artefatos!). Nos artefatos, foque em 220%+ Recarga e Vida.'
    }
  },
  {
    match: /iansan|shenhe|xianyun|sara|charlotte/,
    build: {
      roleLabel: 'Buffer / Healer · ATQ Alto & Recarga',
      category: 'support',
      primaryStatLabel: 'ATQ & Recarga',
      scalingStat: 'atk',
      targets: { atk: 2700, er: 190 },
      weights: { hp: 0, atk: 1.0, def: 0, critRate: 0.3, critDmg: 0.15, er: 1.0, em: 0 },
      usefulSubstats: ['atk', 'er', 'critRate'],
      recommendedSets: ['Pergaminho do Herói (4p)', 'Antigo Ritual Real (4p)'],
      recommendedMainStats: { sands: 'ATQ% / Recarga', goblet: 'ATQ%', circlet: 'ATQ%' },
      tip: 'Maximize ATQ% (para potencializar buff/cura) mantendo Recarga confortável.'
    }
  },
  {
    match: /faruzan|mona|jean|mika|dori|sayu|lynette|collei|aino|jahoda|ororon/,
    build: {
      roleLabel: 'Suporte / Bateria · Recarga & Utilidade',
      category: 'support',
      primaryStatLabel: 'Recarga',
      scalingStat: 'er',
      targets: { er: 205, atk: 1500, critRate: 50, critDmg: 110 },
      weights: { hp: 0.25, atk: 0.45, def: 0, critRate: 0.5, critDmg: 0.35, er: 1.0, em: 0.3 },
      usefulSubstats: ['er', 'atk', 'critRate', 'critDmg'],
      recommendedSets: ['Antigo Ritual Real (4p)', 'Pergaminho do Herói (4p)', 'Sombra Verde (4p)'],
      recommendedMainStats: { sands: 'Recarga', goblet: 'Dano Elemental / ATQ%', circlet: 'Taxa (Favonius) / Crítico' },
      tip: 'Recarga de Energia é prioridade absoluta para garantir o Supremo em todas as rotações.'
    }
  },

  // ===================== SUB-DPS CLÁSSICOS =====================
  {
    match: /xingqiu|fischl|beidou|rosaria|kaeya|emilie/,
    build: {
      roleLabel: 'Sub-DPS Off-Field · Crítico, ATQ & Recarga',
      category: 'subdps',
      primaryStatLabel: 'Crítico & Recarga',
      scalingStat: 'atk',
      targets: { atk: 1850, critRate: 70, critDmg: 165, er: 165 },
      weights: { hp: 0, atk: 0.85, def: 0, critRate: 1.0, critDmg: 0.95, er: 0.8, em: 0.25 },
      usefulSubstats: ['critRate', 'critDmg', 'atk', 'er'],
      recommendedSets: ['Selo da Insulação (4p)', 'Trupe Dourada (4p)'],
      recommendedMainStats: { sands: 'ATQ% / Recarga', goblet: 'Dano Elemental', circlet: 'Taxa / Dano Crítico' },
      tip: 'Equilibre Recarga suficiente para rotacionar com facilidade e bom Crítico.'
    }
  },
  {
    match: /raiden|shougun/,
    build: {
      roleLabel: 'Main / Driver Electro · Recarga, Crítico & ATQ',
      category: 'dps',
      primaryStatLabel: 'Recarga & Crítico',
      scalingStat: 'er',
      targets: { atk: 1950, critRate: 72, critDmg: 160, er: 250 },
      weights: { hp: 0, atk: 0.8, def: 0, critRate: 1.0, critDmg: 0.95, er: 1.0, em: 0 },
      usefulSubstats: ['critRate', 'critDmg', 'er', 'atk'],
      recommendedSets: ['Selo da Insulação (4p)'],
      recommendedMainStats: { sands: 'Recarga / ATQ%', goblet: 'Dano Electro / ATQ%', circlet: 'Taxa / Dano Crítico' },
      tip: 'Com Selo da Insulação, Recarga vira Bônus de Dano Electro e Dano de Supremo.'
    }
  },
  {
    match: /ayaka/,
    build: {
      roleLabel: 'Main DPS Cryo (Congelar) · ATQ, Dano Crítico & Recarga',
      category: 'dps',
      primaryStatLabel: 'ATQ & Dano Crítico',
      scalingStat: 'atk',
      targets: { atk: 2100, critRate: 45, critDmg: 235, er: 135 },
      weights: { hp: 0, atk: 0.95, def: 0, critRate: 0.85, critDmg: 1.0, er: 0.75, em: 0 },
      usefulSubstats: ['atk', 'critDmg', 'critRate', 'er'],
      recommendedSets: ['Herói Invernal (4p)'],
      recommendedMainStats: { sands: 'ATQ%', goblet: 'Dano Cryo', circlet: 'Dano Crítico' },
      tip: 'Com Herói Invernal + Ressonância Cryo (+55% Taxa), 40–45% de Taxa base já fecha 100%.'
    }
  }
];

const DEFAULT_ATK_DPS: CharacterIdealBuild = {
  roleLabel: 'DPS Principal · ATQ & Crítico',
  category: 'dps',
  primaryStatLabel: 'ATQ & Crítico',
  scalingStat: 'atk',
  targets: { atk: 2050, critRate: 75, critDmg: 195, er: 125 },
  weights: { hp: 0, atk: 0.9, def: 0, critRate: 1.0, critDmg: 1.0, er: 0.45, em: 0.25 },
  usefulSubstats: ['critRate', 'critDmg', 'atk', 'er'],
  recommendedSets: ['Caçador das Sombras (4p)', 'Selo da Insulação (4p)', 'Gladiador (4p)'],
  recommendedMainStats: { sands: 'ATQ%', goblet: 'Dano Elemental', circlet: 'Taxa / Dano Crítico' },
  tip: 'Mantenha proporção 1:2 entre Taxa e Dano Crítico com ATQ sólido e Recarga confortável.'
};

export function getCharacterIdealBuild(char: Pick<CharacterBuild, 'name' | 'element'>): CharacterIdealBuild {
  const normalized = char.name.toLowerCase();
  for (const entry of PROFILES) {
    if (entry.match.test(normalized)) {
      return entry.build;
    }
  }
  return DEFAULT_ATK_DPS;
}
