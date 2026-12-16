import type { ElementType } from '@/types/nexus';

export const ELEMENT_THEME: Record<
  ElementType,
  { color: string; glow: string; badgeClass: string; label: string }
> = {
  Pyro: {
    color: '#ef7938',
    glow: 'rgba(239, 121, 56, 0.28)',
    badgeClass: 'border-orange-400/50 bg-orange-500/15 text-orange-200',
    label: 'Pyro'
  },
  Hydro: {
    color: '#4cc2f1',
    glow: 'rgba(76, 194, 241, 0.28)',
    badgeClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
    label: 'Hydro'
  },
  Cryo: {
    color: '#9fd6e3',
    glow: 'rgba(159, 214, 227, 0.28)',
    badgeClass: 'border-cyan-300/50 bg-cyan-400/15 text-cyan-100',
    label: 'Cryo'
  },
  Electro: {
    color: '#b68ce8',
    glow: 'rgba(182, 140, 232, 0.28)',
    badgeClass: 'border-violet-400/50 bg-violet-500/15 text-violet-200',
    label: 'Electro'
  },
  Anemo: {
    color: '#74c2a8',
    glow: 'rgba(116, 194, 168, 0.28)',
    badgeClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    label: 'Anemo'
  },
  Geo: {
    color: '#fab632',
    glow: 'rgba(250, 182, 50, 0.28)',
    badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    label: 'Geo'
  },
  Dendro: {
    color: '#a5c83b',
    glow: 'rgba(165, 200, 59, 0.28)',
    badgeClass: 'border-lime-400/50 bg-lime-500/15 text-lime-200',
    label: 'Dendro'
  }
};

export function enkaAsset(iconName: string): string {
  return `https://enka.network/ui/${iconName}.png`;
}

export interface RegionAtmosphere {
  name: string;
  subtitle: string;
  accent: string;
  gradient: string;
  backgroundUrl?: string;
}

export const REGION_ATMOSPHERE: Record<string, RegionAtmosphere> = {
  Mondstadt: {
    name: 'Mondstadt',
    subtitle: 'Cidade da Liberdade e dos Ventos',
    accent: '#74c2a8',
    backgroundUrl: 'https://enka.network/ui/UI_NameCardPic_Md_P.png',
    gradient:
      'radial-gradient(ellipse at 50% 12%, rgba(116, 194, 168, 0.32), transparent 56%), radial-gradient(circle at 80% 75%, rgba(56, 189, 248, 0.16), transparent 45%), linear-gradient(180deg, #06121a 0%, #0b1c26 55%, #060b14 100%)'
  },
  Liyue: {
    name: 'Liyue',
    subtitle: 'Porto dos Contratos e do Ouro',
    accent: '#f1c775',
    backgroundUrl: 'https://enka.network/ui/UI_NameCardPic_Ly_P.png',
    gradient:
      'radial-gradient(ellipse at 50% 12%, rgba(241, 199, 117, 0.3), transparent 56%), radial-gradient(circle at 20% 78%, rgba(217, 119, 6, 0.16), transparent 45%), linear-gradient(180deg, #130f08 0%, #1c1710 55%, #070a12 100%)'
  },
  Inazuma: {
    name: 'Inazuma',
    subtitle: 'Arquipélago da Eternidade',
    accent: '#c084fc',
    backgroundUrl: 'https://enka.network/ui/UI_NameCardPic_Yae1_P.png',
    gradient:
      'radial-gradient(ellipse at 50% 12%, rgba(168, 85, 247, 0.32), transparent 56%), radial-gradient(circle at 82% 72%, rgba(129, 140, 248, 0.18), transparent 45%), linear-gradient(180deg, #100920 0%, #191030 55%, #070914 100%)'
  },
  Sumeru: {
    name: 'Sumeru',
    subtitle: 'Nação da Sabedoria e das Florestas',
    accent: '#4ade80',
    backgroundUrl: 'https://enka.network/ui/UI_NameCardPic_Nahida_P.png',
    gradient:
      'radial-gradient(ellipse at 50% 12%, rgba(74, 222, 128, 0.28), transparent 56%), radial-gradient(circle at 18% 78%, rgba(234, 179, 8, 0.14), transparent 45%), linear-gradient(180deg, #071610 0%, #0d2118 55%, #060c12 100%)'
  },
  Fontaine: {
    name: 'Fontaine',
    subtitle: 'Corte da Justiça e das Águas',
    accent: '#38bdf8',
    backgroundUrl: 'https://enka.network/ui/UI_NameCardPic_Fontaine1_P.png',
    gradient:
      'radial-gradient(ellipse at 50% 12%, rgba(56, 189, 248, 0.34), transparent 56%), radial-gradient(circle at 80% 78%, rgba(59, 130, 246, 0.2), transparent 45%), linear-gradient(180deg, #061022 0%, #0b1c36 55%, #050914 100%)'
  },
  Natlan: {
    name: 'Natlan',
    subtitle: 'Terra das Chamas e dos Guerreiros',
    accent: '#fb923c',
    backgroundUrl: 'https://enka.network/ui/UI_NameCardPic_Natlan1_P.png',
    gradient:
      'radial-gradient(ellipse at 50% 12%, rgba(249, 115, 22, 0.32), transparent 56%), radial-gradient(circle at 20% 75%, rgba(239, 68, 68, 0.18), transparent 45%), linear-gradient(180deg, #1a0c0a 0%, #26120e 55%, #080912 100%)'
  },
  'Nod-Krai': {
    name: 'Nod-Krai',
    subtitle: 'Fronteira Lunar do Norte',
    accent: '#93c5fd',
    backgroundUrl: 'https://enka.network/ui/UI_NameCardPic_Csxy1_P.png',
    gradient:
      'radial-gradient(ellipse at 50% 12%, rgba(147, 197, 253, 0.3), transparent 56%), radial-gradient(circle at 75% 75%, rgba(192, 132, 252, 0.18), transparent 45%), linear-gradient(180deg, #080d1e 0%, #101933 55%, #050812 100%)'
  },
  Snezhnaya: {
    name: 'Snezhnaya',
    subtitle: 'Terras Gélidas do Inverno',
    accent: '#9fd6e3',
    backgroundUrl: 'https://enka.network/ui/UI_NameCardPic_Snezhnaya1_P.png',
    gradient:
      'radial-gradient(ellipse at 50% 12%, rgba(159, 214, 227, 0.3), transparent 56%), radial-gradient(circle at 25% 75%, rgba(148, 163, 184, 0.16), transparent 45%), linear-gradient(180deg, #09131d 0%, #112233 55%, #060a14 100%)'
  },
  Teyvat: {
    name: 'Teyvat',
    subtitle: 'Universo Estrelado de Teyvat',
    accent: '#f1c775',
    backgroundUrl: 'https://enka.network/ui/UI_NameCardPic_Ly_P.png',
    gradient:
      'radial-gradient(ellipse at 50% 10%, rgba(241, 199, 117, 0.2), transparent 55%), radial-gradient(circle at 22% 24%, rgba(56, 189, 248, 0.14), transparent 40%), radial-gradient(circle at 80% 78%, rgba(168, 85, 247, 0.14), transparent 44%), linear-gradient(180deg, #050914 0%, #091227 55%, #060b18 100%)'
  }
};

export function getRegionBackgroundImage(regionName?: string): string {
  if (!regionName) return REGION_ATMOSPHERE.Teyvat.backgroundUrl!;
  const lower = regionName.toLowerCase();
  if (lower.includes('mondstadt') || lower.includes('espinha') || lower.includes('vento'))
    return REGION_ATMOSPHERE.Mondstadt.backgroundUrl!;
  if (lower.includes('liyue') || lower.includes('chenyu') || lower.includes('laixin') || lower.includes('despenhadeiro') || lower.includes('abismo'))
    return REGION_ATMOSPHERE.Liyue.backgroundUrl!;
  if (lower.includes('inazuma') || lower.includes('enkanomiya'))
    return REGION_ATMOSPHERE.Inazuma.backgroundUrl!;
  if (lower.includes('sumeru')) return REGION_ATMOSPHERE.Sumeru.backgroundUrl!;
  if (lower.includes('fontaine') || lower.includes('mar antigo'))
    return REGION_ATMOSPHERE.Fontaine.backgroundUrl!;
  if (lower.includes('natlan') || lower.includes('montanha sagrada'))
    return REGION_ATMOSPHERE.Natlan.backgroundUrl!;
  if (lower.includes('nod-krai') || lower.includes('espaço'))
    return REGION_ATMOSPHERE['Nod-Krai'].backgroundUrl!;
  if (lower.includes('snezhnaya')) return REGION_ATMOSPHERE.Snezhnaya.backgroundUrl!;
  return REGION_ATMOSPHERE.Teyvat.backgroundUrl!;
}

export function getOfficialNationInsignia(regionName?: string): string | null {
  const n = (regionName || '').toLowerCase();
  if (n.includes('natlan') || n.includes('montanha sagrada')) {
    return 'https://static.wikia.nocookie.net/gensin-impact/images/1/10/Emblem_Natlan_White.png';
  }
  if (n.includes('nod-krai') || n.includes('nodkrai')) {
    return 'https://static.wikia.nocookie.net/gensin-impact/images/6/62/Emblem_Nod-Krai_White.png';
  }
  if (
    n.includes('templo do espaço') ||
    n.includes('templo do espaco') ||
    n.includes('pico do repouso') ||
    n.includes('repouso do vento')
  ) {
    return 'https://static.wikia.nocookie.net/gensin-impact/images/9/99/Emblem_Mondstadt_White.png';
  }
  return null;
}

export function getRegionAtmosphere(region?: string): RegionAtmosphere {
  if (!region) return REGION_ATMOSPHERE.Teyvat;
  if (REGION_ATMOSPHERE[region]) return REGION_ATMOSPHERE[region];
  const lower = region.toLowerCase();
  if (lower.includes('mondstadt')) return REGION_ATMOSPHERE.Mondstadt;
  if (lower.includes('liyue')) return REGION_ATMOSPHERE.Liyue;
  if (lower.includes('inazuma')) return REGION_ATMOSPHERE.Inazuma;
  if (lower.includes('sumeru')) return REGION_ATMOSPHERE.Sumeru;
  if (lower.includes('fontaine')) return REGION_ATMOSPHERE.Fontaine;
  if (lower.includes('natlan')) return REGION_ATMOSPHERE.Natlan;
  if (lower.includes('nod-krai') || lower.includes('nodkrai')) return REGION_ATMOSPHERE['Nod-Krai'];
  if (lower.includes('snezhnaya') || lower.includes('fatui')) return REGION_ATMOSPHERE.Snezhnaya;
  return REGION_ATMOSPHERE.Teyvat;
}

export const CHARACTER_ASSETS = {
  yelan: {
    splash: enkaAsset('UI_Gacha_AvatarImg_Yelan'),
    avatar: enkaAsset('UI_AvatarIcon_Yelan')
  },
  arlecchino: {
    splash: enkaAsset('UI_Gacha_AvatarImg_Arlecchino'),
    avatar: enkaAsset('UI_AvatarIcon_Arlecchino')
  },
  furina: {
    splash: enkaAsset('UI_Gacha_AvatarImg_Furina'),
    avatar: enkaAsset('UI_AvatarIcon_Furina')
  },
  neuvillette: {
    splash: enkaAsset('UI_Gacha_AvatarImg_Neuvillette'),
    avatar: enkaAsset('UI_AvatarIcon_Neuvillette')
  },
  raiden: {
    splash: enkaAsset('UI_Gacha_AvatarImg_Shougun'),
    avatar: enkaAsset('UI_AvatarIcon_Shougun')
  },
  hutao: {
    splash: enkaAsset('UI_Gacha_AvatarImg_Hutao'),
    avatar: enkaAsset('UI_AvatarIcon_Hutao')
  },
  nahida: {
    splash: enkaAsset('UI_Gacha_AvatarImg_Nahida'),
    avatar: enkaAsset('UI_AvatarIcon_Nahida')
  }
};

export const WEAPON_ASSETS = {
  aquaSimulacra: enkaAsset('UI_EquipIcon_Bow_Kirin_Awaken'),
  crimsonMoon: enkaAsset('UI_EquipIcon_Pole_BloodMoon_Awaken'),
  splendor: enkaAsset('UI_EquipIcon_Sword_Regalis_Awaken'),
  tome: enkaAsset('UI_EquipIcon_Catalyst_Iudex_Awaken'),
  engulfing: enkaAsset('UI_EquipIcon_Pole_Narukami_Awaken'),
  homa: enkaAsset('UI_EquipIcon_Pole_Homa_Awaken'),
  thousandsDreams: enkaAsset('UI_EquipIcon_Catalyst_Ayus_Awaken')
};

export const ARTIFACT_SET_ICONS = {
  emblem: [
    enkaAsset('UI_RelicIcon_15020_4'),
    enkaAsset('UI_RelicIcon_15020_2'),
    enkaAsset('UI_RelicIcon_15020_5'),
    enkaAsset('UI_RelicIcon_15020_1'),
    enkaAsset('UI_RelicIcon_15020_3')
  ],
  whimsy: [
    enkaAsset('UI_RelicIcon_15035_4'),
    enkaAsset('UI_RelicIcon_15035_2'),
    enkaAsset('UI_RelicIcon_15035_5'),
    enkaAsset('UI_RelicIcon_15035_1'),
    enkaAsset('UI_RelicIcon_15035_3')
  ],
  goldenTroupe: [
    enkaAsset('UI_RelicIcon_15032_4'),
    enkaAsset('UI_RelicIcon_15032_2'),
    enkaAsset('UI_RelicIcon_15032_5'),
    enkaAsset('UI_RelicIcon_15032_1'),
    enkaAsset('UI_RelicIcon_15032_3')
  ],
  marechaussee: [
    enkaAsset('UI_RelicIcon_15031_4'),
    enkaAsset('UI_RelicIcon_15031_2'),
    enkaAsset('UI_RelicIcon_15031_5'),
    enkaAsset('UI_RelicIcon_15031_1'),
    enkaAsset('UI_RelicIcon_15031_3')
  ],
  crimsonWitch: [
    enkaAsset('UI_RelicIcon_15006_4'),
    enkaAsset('UI_RelicIcon_15006_2'),
    enkaAsset('UI_RelicIcon_15006_5'),
    enkaAsset('UI_RelicIcon_15006_1'),
    enkaAsset('UI_RelicIcon_15006_3')
  ],
  deepwood: [
    enkaAsset('UI_RelicIcon_15025_4'),
    enkaAsset('UI_RelicIcon_15025_2'),
    enkaAsset('UI_RelicIcon_15025_5'),
    enkaAsset('UI_RelicIcon_15025_1'),
    enkaAsset('UI_RelicIcon_15025_3')
  ]
};
