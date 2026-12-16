import { enkaAsset } from '@/lib/assets';
import charactersStore from '@/lib/enka-store/characters.json';
import locStore from '@/lib/enka-store/loc.json';
import yattaAvatars from '@/lib/enka-store/yatta-avatar-pt.json';
import yattaReliquary from '@/lib/enka-store/yatta-reliquary-pt.json';
import yattaWeapons from '@/lib/enka-store/yatta-weapon-pt.json';
import type {
  ArtifactPiece,
  CharacterBuild,
  ElementType,
  PlayerProfile,
  SyncSource
} from '@/types/nexus';

interface YattaAvatarItem {
  id: number;
  rank: number;
  name: string;
  element: string | null;
  region?: string | null;
  icon: string;
}

function normalizeRegionName(raw?: string | null): string {
  if (!raw) return 'Teyvat';
  const upper = raw.toUpperCase();
  if (upper.includes('MONDSTADT')) return 'Mondstadt';
  if (upper.includes('LIYUE')) return 'Liyue';
  if (upper.includes('INAZUMA')) return 'Inazuma';
  if (upper.includes('SUMERU')) return 'Sumeru';
  if (upper.includes('FONTAINE')) return 'Fontaine';
  if (upper.includes('NATLAN')) return 'Natlan';
  if (upper.includes('NODKRAI')) return 'Nod-Krai';
  if (upper.includes('SNEZHNAYA') || upper.includes('FATUI')) return 'Snezhnaya';
  return 'Teyvat';
}

interface YattaWeaponItem {
  id: number;
  rank: number;
  name: string;
  icon: string;
}

interface YattaRelicItem {
  id: number;
  name: string;
  icon: string;
}

interface EnkaCharEntry {
  Element?: string;
  SkillOrder?: number[];
  NameTextMapHash?: number;
  SideIconName?: string;
  QualityType?: string;
  Costumes?: Record<
    string,
    {
      icon?: string;
      art?: string;
    }
  >;
}

const YATTA_ELEMENT_MAP: Record<string, ElementType> = {
  Fire: 'Pyro',
  Water: 'Hydro',
  Ice: 'Cryo',
  Electric: 'Electro',
  Wind: 'Anemo',
  Rock: 'Geo',
  Grass: 'Dendro'
};

const STAT_LABELS: Record<string, string> = {
  FIGHT_PROP_CRITICAL: 'Taxa Crítica',
  FIGHT_PROP_CRITICAL_HURT: 'Dano Crítico',
  FIGHT_PROP_ATTACK_PERCENT: 'ATQ%',
  FIGHT_PROP_HP_PERCENT: 'HP%',
  FIGHT_PROP_DEFENSE_PERCENT: 'DEF%',
  FIGHT_PROP_CHARGE_EFFICIENCY: 'Recarga',
  FIGHT_PROP_ELEMENT_MASTERY: 'Prof. Elemental',
  FIGHT_PROP_ATTACK: 'ATQ',
  FIGHT_PROP_HP: 'HP',
  FIGHT_PROP_DEFENSE: 'DEF',
  FIGHT_PROP_FIRE_ADD_HURT: 'Bônus Pyro',
  FIGHT_PROP_WATER_ADD_HURT: 'Bônus Hydro',
  FIGHT_PROP_ICE_ADD_HURT: 'Bônus Cryo',
  FIGHT_PROP_ELEC_ADD_HURT: 'Bônus Electro',
  FIGHT_PROP_WIND_ADD_HURT: 'Bônus Anemo',
  FIGHT_PROP_ROCK_ADD_HURT: 'Bônus Geo',
  FIGHT_PROP_GRASS_ADD_HURT: 'Bônus Dendro',
  FIGHT_PROP_PHYSICAL_ADD_HURT: 'Bônus Físico',
  FIGHT_PROP_HEAL_ADD: 'Bônus Cura'
};

const SLOT_LABELS: Record<string, string> = {
  EQUIP_BRACER: 'Flor da Vida',
  EQUIP_NECKLACE: 'Pluma da Morte',
  EQUIP_SHOES: 'Areia do Tempo',
  EQUIP_RING: 'Cálice de Eonothem',
  EQUIP_DRESS: 'Tiara de Logos'
};

const PERCENT_PROPS = new Set([
  'FIGHT_PROP_CRITICAL',
  'FIGHT_PROP_CRITICAL_HURT',
  'FIGHT_PROP_ATTACK_PERCENT',
  'FIGHT_PROP_HP_PERCENT',
  'FIGHT_PROP_DEFENSE_PERCENT',
  'FIGHT_PROP_CHARGE_EFFICIENCY',
  'FIGHT_PROP_FIRE_ADD_HURT',
  'FIGHT_PROP_WATER_ADD_HURT',
  'FIGHT_PROP_ICE_ADD_HURT',
  'FIGHT_PROP_ELEC_ADD_HURT',
  'FIGHT_PROP_WIND_ADD_HURT',
  'FIGHT_PROP_ROCK_ADD_HURT',
  'FIGHT_PROP_GRASS_ADD_HURT',
  'FIGHT_PROP_PHYSICAL_ADD_HURT',
  'FIGHT_PROP_HEAL_ADD'
]);

const avatarItems = (
  yattaAvatars as unknown as { data: { items: Record<string, YattaAvatarItem> } }
).data.items;
const weaponItems = (yattaWeapons as { data: { items: Record<string, YattaWeaponItem> } })
  .data.items;
const relicItems = (yattaReliquary as { data: { items: Record<string, YattaRelicItem> } })
  .data.items;
const enkaChars = charactersStore as Record<string, EnkaCharEntry>;
const ptLoc = (locStore as { pt?: Record<string, string>; en?: Record<string, string> }).pt || {};
const enLoc = (locStore as { pt?: Record<string, string>; en?: Record<string, string> }).en || {};

const weaponByIcon = new Map<string, YattaWeaponItem>();
for (const w of Object.values(weaponItems)) {
  if (w.icon) weaponByIcon.set(w.icon, w);
}

function pct(val: unknown): number {
  return typeof val === 'number' ? Number((val * 100).toFixed(1)) : 0;
}

function resolveLoc(hash: string | number | undefined): string | null {
  if (!hash) return null;
  const key = String(hash);
  return ptLoc[key] || enLoc[key] || null;
}

function resolveArtifactSetName(iconName: string, setHash?: string | number): string {
  const match = iconName.match(/UI_RelicIcon_(\d+)_/);
  if (match && relicItems[match[1]]) {
    return relicItems[match[1]].name;
  }
  const localized = resolveLoc(setHash);
  if (localized) return localized;
  return 'Conjunto de Artefatos';
}

export function parseEnkaPayload(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw: any,
  uidFallback: string,
  source: SyncSource = 'uid'
): PlayerProfile {
  if (!raw || typeof raw !== 'object' || !raw.playerInfo) {
    throw new Error('Dados inválidos: bloco "playerInfo" não encontrado.');
  }

  const info = raw.playerInfo;
  const avatars = Array.isArray(raw.avatarInfoList) ? raw.avatarInfoList : [];

  if (avatars.length === 0) {
    throw new Error(
      'Este UID não possui personagens expostos na Vitrine pública do jogo.'
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const characters: CharacterBuild[] = avatars.map((av: any, idx: number) => {
    const avatarId = Number(av.avatarId || 0);
    const yattaMeta = avatarItems[String(avatarId)];
    const enkaMeta = enkaChars[String(avatarId)];

    const fp = av.fightPropMap || {};
    const equips = Array.isArray(av.equipList) ? av.equipList : [];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const weaponEq = equips.find((e: any) => e?.flat?.itemType === 'ITEM_WEAPON');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const artifactEqs = equips.filter((e: any) => e?.flat?.itemType === 'ITEM_RELIQUARY');

    // Ordem real das habilidades conforme SkillOrder
    const skillMap = av.skillLevelMap || {};
    const skillOrder = enkaMeta?.SkillOrder;
    let talents: [number, number, number];
    if (Array.isArray(skillOrder) && skillOrder.length >= 3) {
      talents = [
        Number(skillMap[String(skillOrder[0])] || 1),
        Number(skillMap[String(skillOrder[1])] || 1),
        Number(skillMap[String(skillOrder[2])] || 1)
      ];
    } else {
      const vals = Object.values(skillMap).map((v) => Number(v || 1));
      talents = [vals[0] || 1, vals[1] || 1, vals[2] || 1];
    }

    const rawElement = yattaMeta?.element || enkaMeta?.Element || 'Fire';
    const element: ElementType = YATTA_ELEMENT_MAP[rawElement] || 'Pyro';

    const elemPropByElement: Record<ElementType, string> = {
      Pyro: '40',
      Electro: '41',
      Hydro: '42',
      Dendro: '43',
      Anemo: '44',
      Geo: '45',
      Cryo: '46'
    };

    const elemBonusVal = Number(fp[elemPropByElement[element]] || 0);
    const physBonusVal = Number(fp['30'] || 0);
    const dmgBonusLabel =
      physBonusVal > elemBonusVal
        ? 'Bônus Dano Físico'
        : `Bônus Dano ${element}`;
    const dmgBonusValue = `${pct(Math.max(elemBonusVal, physBonusVal))}%`;

    // Arma real (nome exato em PT-BR)
    const weaponFlat = weaponEq?.flat || {};
    const weaponId = String(weaponEq?.itemId || '');
    const weaponIconCode = String(weaponFlat.icon || '');
    const yattaWep =
      weaponItems[weaponId] || weaponByIcon.get(weaponIconCode) || null;
    const weaponName =
      yattaWep?.name ||
      resolveLoc(weaponFlat.nameTextMapHash) ||
      'Arma Equipada';

    const weaponStats = Array.isArray(weaponFlat.weaponStats) ? weaponFlat.weaponStats : [];
    const baseAtk = weaponStats[0]
      ? Math.round(Number(weaponStats[0].statValue || 0))
      : null;
    const subProp = weaponStats[1];
    const subStatStr = subProp
      ? `${STAT_LABELS[subProp.appendPropId] || subProp.appendPropId} ${subProp.statValue}${PERCENT_PROPS.has(subProp.appendPropId) ? '%' : ''}`
      : 'Sem sub-atributo';

    const refMap = weaponEq?.weapon?.affixMap
      ? Object.values(weaponEq.weapon.affixMap).map(Number)
      : [0];

    const weaponIconUrl = weaponIconCode
      ? enkaAsset(weaponIconCode)
      : enkaAsset('UI_EquipIcon_Sword_Blunt');

    // Artefatos reais (nome do conjunto em PT-BR)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const artifacts: ArtifactPiece[] = artifactEqs.map((art: any) => {
      const flat = art.flat || {};
      const iconCode = String(flat.icon || '');
      const mainProp = flat.reliquaryMainstat || {};
      const mainId = String(mainProp.mainPropId || '');
      const mainVal = mainProp.statValue ?? '';
      const mainSuffix = PERCENT_PROPS.has(mainId) ? '%' : '';

      const subList = Array.isArray(flat.reliquarySubstats) ? flat.reliquarySubstats : [];

      return {
        slot: SLOT_LABELS[flat.equipType] || 'Artefato',
        set: resolveArtifactSetName(iconCode, flat.setNameTextMapHash),
        mainStat: `${STAT_LABELS[mainId] || mainId} ${mainVal}${mainSuffix}`,
        iconUrl: iconCode ? enkaAsset(iconCode) : enkaAsset('UI_RelicIcon_15020_4'),
        rarity: flat.rankLevel === 4 ? 4 : 5,
        level: Math.max(0, Number(art.reliquary?.level || 1) - 1),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        substats: subList.map((s: any) => ({
          label: STAT_LABELS[s.appendPropId] || String(s.appendPropId),
          value: Number(s.statValue || 0),
          isPercent: PERCENT_PROPS.has(String(s.appendPropId))
        }))
      };
    });

    // Nome, avatar e skin/traje real
    const charName =
      yattaMeta?.name ||
      resolveLoc(enkaMeta?.NameTextMapHash) ||
      `Personagem #${avatarId}`;

    const baseAvatarIcon =
      yattaMeta?.icon ||
      (enkaMeta?.SideIconName
        ? enkaMeta.SideIconName.replace('_Side_', '_')
        : 'UI_AvatarIcon_PlayerGirl');
    const baseSplashIcon = baseAvatarIcon.replace(
      'UI_AvatarIcon_',
      'UI_Gacha_AvatarImg_'
    );

    const costumeId = av.costumeId ? String(av.costumeId) : '';
    const costumeMeta =
      costumeId && enkaMeta?.Costumes?.[costumeId]
        ? enkaMeta.Costumes[costumeId]
        : null;

    const avatarUrl = enkaAsset(costumeMeta?.icon || baseAvatarIcon);
    const splashUrl = enkaAsset(costumeMeta?.art || baseSplashIcon);

    const rarity: 4 | 5 =
      yattaMeta?.rank === 4 || enkaMeta?.QualityType === 'QUALITY_PURPLE'
        ? 4
        : 5;

    return {
      id: `${avatarId || idx}`,
      name: charName,
      element,
      region: normalizeRegionName(yattaMeta?.region),
      rarity,
      level: Number(av.propMap?.['4001']?.val || 1),
      friendship: Number(av.fetterInfo?.expLevel || 1),
      constellation: Array.isArray(av.talentIdList) ? av.talentIdList.length : 0,
      talents,
      splashUrl,
      avatarUrl,
      weapon: {
        name: weaponName,
        level: Number(weaponEq?.weapon?.level || 1),
        refinement: (refMap[0] || 0) + 1,
        rarity: (Math.max(1, Math.min(5, Number(weaponFlat.rankLevel || 5))) as
          | 1
          | 2
          | 3
          | 4
          | 5),
        baseAtk,
        subStat: subStatStr,
        iconUrl: weaponIconUrl
      },
      stats: {
        hp: Math.round(Number(fp['2000'] || 0)),
        atk: Math.round(Number(fp['2001'] || 0)),
        def: Math.round(Number(fp['2002'] || 0)),
        em: Math.round(Number(fp['28'] || 0)),
        critRate: pct(fp['20']),
        critDmg: pct(fp['22']),
        er: pct(fp['23']),
        dmgBonusLabel,
        dmgBonusValue
      },
      artifacts
    };
  });

  return {
    uid: String(raw.uid || uidFallback),
    source,
    sourceLabel: source === 'json' ? 'JSON Importado · Real' : 'Sync UID · Dados Reais',
    nickname: String(info.nickname || 'Viajante'),
    level: Number(info.level || 1),
    worldLevel: Number(info.worldLevel || 0),
    signature: String(info.signature || ''),
    achievements: Number(info.finishAchievementNum || 0),
    abyss: info.towerFloorIndex
      ? `${info.towerFloorIndex}-${info.towerLevelIndex || 1}`
      : '—',
    characters
  };
}
