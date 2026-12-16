import type { ThemeConfig, ThemeStyleId } from '@/types/nexus';

export interface ThemePreset {
  id: string;
  styleId: ThemeStyleId;
  name: string;
  tagline: string;
  accentHex: string;
  borderHex: string;
  glassOpacity: number;
  blurPx: number;
  wallpaperUrl: string;
  previewGradient: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'celestial-gold',
    styleId: 'celestial',
    name: 'Trono de Celestia',
    tagline: 'Serifa nobre · Filetes dourados',
    accentHex: '#f1c775',
    borderHex: '#d3bc8e',
    glassOpacity: 0.74,
    blurPx: 14,
    wallpaperUrl: '',
    previewGradient: 'linear-gradient(135deg, #091224 0%, #1d2238 52%, #594119 100%)'
  },
  {
    id: 'akasha-terminal',
    styleId: 'akasha',
    name: 'Terminal Akasha',
    tagline: 'Sci-Fi Sumeru · Cantos chanfrados',
    accentHex: '#34d399',
    borderHex: '#10b981',
    glassOpacity: 0.82,
    blurPx: 10,
    wallpaperUrl: '',
    previewGradient: 'linear-gradient(135deg, #041312 0%, #092924 55%, #0f513b 100%)'
  },
  {
    id: 'inazuma-narukami',
    styleId: 'narukami',
    name: 'Santuário Narukami',
    tagline: 'Editorial laca · Cantos retos',
    accentHex: '#c084fc',
    borderHex: '#a855f7',
    glassOpacity: 0.8,
    blurPx: 12,
    wallpaperUrl: '',
    previewGradient: 'linear-gradient(135deg, #0d081c 0%, #241242 55%, #5b21b6 100%)'
  },
  {
    id: 'fontaine-court',
    styleId: 'fontaine',
    name: 'Corte de Fontaine',
    tagline: 'Art Déco · Safira & latão',
    accentHex: '#38bdf8',
    borderHex: '#e2bd72',
    glassOpacity: 0.78,
    blurPx: 14,
    wallpaperUrl: '',
    previewGradient: 'linear-gradient(135deg, #051126 0%, #0d284d 55%, #1d4e89 100%)'
  },
  {
    id: 'natlan-forge',
    styleId: 'natlan',
    name: 'Forja de Natlan',
    tagline: 'Obsidiana bold · Cortes angulares',
    accentHex: '#fb923c',
    borderHex: '#f97316',
    glassOpacity: 0.85,
    blurPx: 8,
    wallpaperUrl: '',
    previewGradient: 'linear-gradient(135deg, #160908 0%, #3a140d 55%, #9a3412 100%)'
  },
  {
    id: 'minimal-atelier',
    styleId: 'atelier',
    name: 'Galeria Minimalista',
    tagline: 'Ultra-clean · Curvas suaves',
    accentHex: '#e2e8f0',
    borderHex: '#94a3b8',
    glassOpacity: 0.72,
    blurPx: 18,
    wallpaperUrl: '',
    previewGradient: 'linear-gradient(135deg, #0e1117 0%, #1c222d 55%, #334155 100%)'
  }
];

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  presetId: 'celestial-gold',
  styleId: 'celestial',
  colorMode: 'dark',
  accentHex: '#f1c775',
  borderHex: '#d3bc8e',
  glassOpacity: 0.74,
  blurPx: 14,
  wallpaperUrl: '',
  wallpaperDim: 0.45,
  ambientEffect: 'element',
  animationIntensity: 0.75,
  enabledElements: {
    Pyro: true,
    Hydro: true,
    Cryo: true,
    Electro: true,
    Anemo: true,
    Geo: true,
    Dendro: true
  },
  layoutDensity: 'comfortable',
  homeSections: {
    hero: true,
    roster: true,
    kpis: true,
    exploration: true,
    panels: true
  },
  customPhotos: {},
  customUltimates: {}
};

export const DOMAIN_SCHEDULE: Record<
  'mon_thu' | 'tue_fri' | 'wed_sat' | 'sun',
  Array<{ id: string; title: string; region: string; chars: string; domain: string }>
> = {
  mon_thu: [
    {
      id: 'dom_prosperity',
      title: 'Livros da Prosperidade',
      region: 'Liyue',
      chars: 'Yelan, Xiao, Shenhe, Keqing, Gaming',
      domain: 'Mansão Taishan'
    },
    {
      id: 'dom_freedom',
      title: 'Livros da Liberdade',
      region: 'Mondstadt',
      chars: 'Tartaglia, Klee, Barbara, Sucrose',
      domain: 'Fenda Abandonada'
    },
    {
      id: 'dom_equity',
      title: 'Livros da Igualdade',
      region: 'Fontaine',
      chars: 'Neuvillette, Navia, Lyney, Sigewinne',
      domain: 'Glória Pálida Esquecida'
    }
  ],
  tue_fri: [
    {
      id: 'dom_diligence',
      title: 'Livros da Diligência',
      region: 'Liyue',
      chars: 'Hu Tao, Kazuha, Xiangling, Ganyu',
      domain: 'Mansão Taishan'
    },
    {
      id: 'dom_justice',
      title: 'Livros da Justiça',
      region: 'Fontaine',
      chars: 'Furina, Clorinde, Charlotte',
      domain: 'Glória Pálida Esquecida'
    },
    {
      id: 'dom_ingenuity',
      title: 'Livros da Engenhosidade',
      region: 'Sumeru',
      chars: 'Nahida, Alhaitham, Layla',
      domain: 'Torre da Ignorância'
    }
  ],
  wed_sat: [
    {
      id: 'dom_light',
      title: 'Livros da Luz Celeste',
      region: 'Inazuma',
      chars: 'Raiden Shogun, Yae Miko, Chiori',
      domain: 'Jardim Violeta'
    },
    {
      id: 'dom_order',
      title: 'Livros da Ordem',
      region: 'Fontaine',
      chars: 'Arlecchino, Wriothesley, Chevreuse',
      domain: 'Glória Pálida Esquecida'
    },
    {
      id: 'dom_gold',
      title: 'Livros do Ouro',
      region: 'Liyue',
      chars: 'Zhongli, Xingqiu, Baizhu, Xianyun',
      domain: 'Mansão Taishan'
    }
  ],
  sun: [
    {
      id: 'dom_sunday',
      title: 'Todos os Domínios de Talentos e Armas',
      region: 'Teyvat',
      chars: 'Domingo libera todos os materiais semanais de talentos e ascensão de armas.',
      domain: 'Todos os Domínios'
    }
  ]
};

export const CHECKIN_REWARDS = [
  { day: 'Dia 1', label: '20.000 Mora', badge: 'Mora' },
  { day: 'Dia 2', label: '3× Exp. do Herói', badge: 'EXP' },
  { day: 'Dia 3', label: '20 Gemas Essenciais', badge: 'Gemas' },
  { day: 'Dia 4', label: '5× Prato Especial', badge: 'Cura' },
  { day: 'Dia 5', label: '20 Gemas Essenciais', badge: 'Gemas' },
  { day: 'Dia 6', label: '4× Minério Místico', badge: 'Arma' },
  { day: 'Dia 7', label: '20 Gemas Essenciais', badge: 'Bônus' }
];
