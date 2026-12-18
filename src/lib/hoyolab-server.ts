import crypto from 'node:crypto';
import { enkaAsset } from '@/lib/assets';
import charactersStore from '@/lib/enka-store/characters.json';
import yattaAvatars from '@/lib/enka-store/yatta-avatar-pt.json';
import type {
  ArtifactPiece,
  CharacterBuild,
  CharacterStats,
  ElementType,
  PlayerProfile
} from '@/types/nexus';

interface EnkaCharCostumeMeta {
  Costumes?: Record<string, { icon?: string; art?: string }>;
}

const enkaChars = charactersStore as unknown as Record<string, EnkaCharCostumeMeta>;

interface YattaAvatarItem {
  id: number;
  name: string;
  region?: string | null;
  icon: string;
}

const avatarCatalog = (
  yattaAvatars as unknown as { data: { items: Record<string, YattaAvatarItem> } }
).data.items;

export interface HoyolabCookiePayload {
  uid: string;
  ltuid: string;
  ltoken: string;
  cookieToken?: string;
}

const HOYO_PROP_LABELS: Record<number, { label: string; isPercent: boolean }> = {
  2: { label: 'HP', isPercent: false },
  3: { label: 'HP%', isPercent: true },
  5: { label: 'ATQ', isPercent: false },
  6: { label: 'ATQ%', isPercent: true },
  8: { label: 'DEF', isPercent: false },
  9: { label: 'DEF%', isPercent: true },
  20: { label: 'Taxa Crítica', isPercent: true },
  22: { label: 'Dano Crítico', isPercent: true },
  23: { label: 'Recarga de Energia', isPercent: true },
  26: { label: 'Bônus de Cura', isPercent: true },
  28: { label: 'Proficiência Elemental', isPercent: false },
  30: { label: 'Bônus Físico', isPercent: true },
  40: { label: 'Bônus Pyro', isPercent: true },
  41: { label: 'Bônus Electro', isPercent: true },
  42: { label: 'Bônus Hydro', isPercent: true },
  43: { label: 'Bônus Dendro', isPercent: true },
  44: { label: 'Bônus Anemo', isPercent: true },
  45: { label: 'Bônus Geo', isPercent: true },
  46: { label: 'Bônus Cryo', isPercent: true }
};

const RELIC_POS_LABELS: Record<number, string> = {
  1: 'Flor da Vida',
  2: 'Pluma da Morte',
  3: 'Areia do Tempo',
  4: 'Cálice de Erátema',
  5: 'Tiara de Logos'
};

function getCryptoKey(): Buffer {
  const raw = (process.env.HOYOLAB_CRYPTO_KEY || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw || 'teyvat-nexus-local-key').digest();
}

export function encryptHoyolabCredentials(payload: HoyolabCookiePayload): {
  ciphertext: string;
  nonce: string;
  authTag: string;
} {
  const key = getCryptoKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plain = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    nonce: iv.toString('base64'),
    authTag: tag.toString('base64')
  };
}

export function decryptHoyolabCredentials(
  ciphertext: string,
  nonce: string,
  authTag: string
): HoyolabCookiePayload {
  const key = getCryptoKey();
  const iv = Buffer.from(nonce, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(Buffer.from(authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final()
  ]);
  return JSON.parse(decrypted.toString('utf8')) as HoyolabCookiePayload;
}

export function getServerRegion(uid: string): string {
  const first = uid.charAt(0);
  if (first === '6') return 'os_usa';
  if (first === '7') return 'os_euro';
  if (first === '8' || first === '1') return 'os_asia';
  if (first === '9') return 'os_cht';
  return 'os_usa';
}

function generateDS(): string {
  const salt = '6s25p5ox5y14umn1p61aqyyvbvvl3lrt';
  const t = Math.floor(Date.now() / 1000);
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let r = '';
  for (let i = 0; i < 6; i++) {
    r += chars[Math.floor(Math.random() * chars.length)];
  }
  const hash = crypto
    .createHash('md5')
    .update(`salt=${salt}&t=${t}&r=${r}`)
    .digest('hex');
  return `${t},${r},${hash}`;
}

function buildHoyolabHeaders(payload: HoyolabCookiePayload): Record<string, string> {
  const cookieHeader = [
    `ltuid_v2=${payload.ltuid}`,
    `ltoken_v2=${payload.ltoken}`,
    `ltuid=${payload.ltuid}`,
    `ltoken=${payload.ltoken}`,
    payload.cookieToken ? `cookie_token_v2=${payload.cookieToken}` : ''
  ]
    .filter(Boolean)
    .join('; ');

  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Cookie: cookieHeader,
    DS: generateDS(),
    'x-rpc-app_version': '1.5.0',
    'x-rpc-client_type': '5',
    'x-rpc-language': 'pt-pt',
    Referer: 'https://act.hoyolab.com/',
    'User-Agent': 'Mozilla/5.0'
  };
}

function normalizeElement(el: string): ElementType {
  const map: Record<string, ElementType> = {
    Pyro: 'Pyro',
    Hydro: 'Hydro',
    Cryo: 'Cryo',
    Electro: 'Electro',
    Anemo: 'Anemo',
    Geo: 'Geo',
    Dendro: 'Dendro'
  };
  return map[el] || 'Hydro';
}

function normalizeRegion(raw?: string | null): string {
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

function parseNumericVal(raw: unknown): number {
  const cleaned = String(raw || '0').replace('%', '').replace(',', '.').trim();
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseDetailCharacterPatch(detailItem: any): Partial<CharacterBuild> {
  const selectedProps = Array.isArray(detailItem?.selected_properties)
    ? detailItem.selected_properties
    : [];

  let hp = 0;
  let atk = 0;
  let def = 0;
  let em = 0;
  let critRate = 5;
  let critDmg = 50;
  let er = 100;
  let dmgBonusLabel = 'Bônus Elemental';
  let dmgBonusValue = '0%';
  let bestDmgBonus = 0;

  for (const p of selectedProps) {
    const pt = Number(p.property_type);
    const val = parseNumericVal(p.final ?? p.base ?? 0);
    if (pt === 2000) hp = Math.round(val);
    else if (pt === 2001) atk = Math.round(val);
    else if (pt === 2002) def = Math.round(val);
    else if (pt === 28) em = Math.round(val);
    else if (pt === 20) critRate = Number(val.toFixed(1));
    else if (pt === 22) critDmg = Number(val.toFixed(1));
    else if (pt === 23) er = Number(val.toFixed(1));
    else if ([30, 40, 41, 42, 43, 44, 45, 46].includes(pt) && val >= bestDmgBonus) {
      bestDmgBonus = val;
      dmgBonusLabel = HOYO_PROP_LABELS[pt]?.label || 'Bônus Elemental';
      dmgBonusValue = `${val.toFixed(1)}%`;
    }
  }

  const stats: CharacterStats | null =
    hp > 0 || atk > 0
      ? {
          hp,
          atk,
          def,
          em,
          critRate,
          critDmg,
          er,
          dmgBonusLabel,
          dmgBonusValue
        }
      : null;

  const rawRelics = Array.isArray(detailItem?.relics) ? detailItem.relics : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const artifacts: ArtifactPiece[] = rawRelics.map((rel: any) => {
    const mainPt = Number(rel.main_property?.property_type || 0);
    const mainMeta = HOYO_PROP_LABELS[mainPt];
    const mainValStr = String(rel.main_property?.value || '');
    const mainStat = mainMeta
      ? `${mainMeta.label} ${mainValStr}`
      : mainValStr || 'Atributo';

    const rawSubs = Array.isArray(rel.sub_property_list) ? rel.sub_property_list : [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const substats = rawSubs.map((sub: any) => {
      const subPt = Number(sub.property_type || 0);
      const subMeta = HOYO_PROP_LABELS[subPt];
      const rawVal = String(sub.value || '0');
      const isPercent = subMeta ? subMeta.isPercent : rawVal.includes('%');
      return {
        label: subMeta?.label || `Atributo ${subPt}`,
        value: parseNumericVal(rawVal),
        isPercent
      };
    });

    return {
      slot: RELIC_POS_LABELS[Number(rel.pos)] || String(rel.pos_name || 'Artefato'),
      set: String(rel.set?.name || 'Conjunto'),
      level: Number(rel.level || 0),
      rarity: Math.max(1, Math.min(5, Number(rel.rarity || 5))) as 1 | 2 | 3 | 4 | 5,
      mainStat,
      iconUrl: String(rel.icon || ''),
      substats
    };
  });

  // Talentos (filtra os 3 talentos ativos principais: skill_type === 1)
  const rawSkills = Array.isArray(detailItem?.skills) ? detailItem.skills : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activeSkills = rawSkills.filter((s: any) => Number(s.skill_type) === 1);
  const talents: [number, number, number] | null =
    activeSkills.length >= 3
      ? [
          Number(activeSkills[0]?.level || 1),
          Number(activeSkills[1]?.level || 1),
          Number(activeSkills[2]?.level || 1)
        ]
      : null;

  const cleanHoyoText = (raw: unknown) =>
    String(raw || '')
      .replace(/<color=[^>]+>/gi, '')
      .replace(/<\/color>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const talentIcons: string[] | undefined =
    activeSkills.length >= 3
      ? [
          String(activeSkills[0]?.icon || ''),
          String(activeSkills[1]?.icon || ''),
          String(activeSkills[2]?.icon || '')
        ]
      : undefined;

  const talentDetails =
    activeSkills.length >= 3
      ? activeSkills.slice(0, 3).map((s: Record<string, unknown>) => ({
          name: cleanHoyoText(s?.name),
          desc: cleanHoyoText(s?.desc).slice(0, 220),
          icon: String(s?.icon || '')
        }))
      : undefined;

  const rawConsts = Array.isArray(detailItem?.constellations)
    ? detailItem.constellations
    : [];
  const constellationIcons: string[] | undefined =
    rawConsts.length >= 6
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rawConsts.slice(0, 6).map((c: any) => String(c?.icon || ''))
      : undefined;

  const constellationDetails =
    rawConsts.length >= 6
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rawConsts.slice(0, 6).map((c: any) => ({
          name: cleanHoyoText(c?.name),
          effect: cleanHoyoText(c?.effect).slice(0, 220),
          icon: String(c?.icon || '')
        }))
      : undefined;

  const w = detailItem?.weapon;
  const weaponPatch = w
    ? {
        name: w.name ? String(w.name) : undefined,
        level: w.level ? Number(w.level) : undefined,
        refinement: w.affix_level ? Number(w.affix_level) : undefined,
        rarity: w.rarity ? Math.max(1, Math.min(5, Number(w.rarity))) : undefined,
        iconUrl: w.icon ? String(w.icon) : undefined,
        baseAtk: w.main_property?.value ? Math.round(parseNumericVal(w.main_property.value)) : null,
        subStat: w.sub_property?.value
          ? `${HOYO_PROP_LABELS[Number(w.sub_property.property_type)]?.label || 'Substatus'} ${w.sub_property.value}`
          : ''
      }
    : null;

  return {
    stats,
    artifacts,
    talents,
    talentIcons,
    talentDetails,
    constellationIcons,
    constellationDetails,
    ...(weaponPatch ? { weaponPatch } : {})
  } as Partial<CharacterBuild>;
}

/**
 * Busca builds completas (atributos, artefatos com substatus e talentos) via HoYoLAB /character/detail
 * para uma lista de IDs de personagens (funciona para TODOS os personagens da conta, não só os 12 do Enka).
 */
export async function fetchHoyolabCharacterDetails(
  payload: HoyolabCookiePayload,
  characterIds: number[]
): Promise<
  Map<
    string,
    Partial<CharacterBuild> & {
      weaponPatch?: {
        name?: string;
        level?: number;
        refinement?: number;
        rarity?: number;
        iconUrl?: string;
        baseAtk: number | null;
        subStat: string;
      };
    }
  >
> {
  const result = new Map<
    string,
    Partial<CharacterBuild> & {
      weaponPatch?: {
        name?: string;
        level?: number;
        refinement?: number;
        rarity?: number;
        iconUrl?: string;
        baseAtk: number | null;
        subStat: string;
      };
    }
  >();
  if (characterIds.length === 0) return result;

  const server = getServerRegion(payload.uid);
  const url = 'https://bbs-api-os.hoyolab.com/game_record/genshin/api/character/detail';

  // Divide em lotes de 16 personagens em paralelo
  const chunks: number[][] = [];
  for (let i = 0; i < characterIds.length; i += 16) {
    chunks.push(characterIds.slice(i, i + 16));
  }

  await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: buildHoyolabHeaders(payload),
          body: JSON.stringify({
            role_id: payload.uid,
            server,
            character_ids: chunk
          }),
          cache: 'no-store'
        });
        const json = await res.json();
        if (json.retcode !== 0 || !Array.isArray(json.data?.list)) return;
        for (const item of json.data.list) {
          const cid = String(item?.base?.id || item?.id || '');
          if (!cid) continue;
          result.set(cid, parseDetailCharacterPatch(item));
        }
      } catch {
        // Falha silenciosa em lote individual para não derrubar o sync completo
      }
    })
  );

  return result;
}

export async function fetchHoyolabLiveProfile(
  payload: HoyolabCookiePayload
): Promise<PlayerProfile> {
  const uid = String(payload.uid || '').trim();
  const ltuid = String(payload.ltuid || '').trim();
  const ltoken = String(payload.ltoken || '').trim();

  if (!/^\d{9,10}$/.test(uid)) {
    throw new Error('Informe um UID válido (9 ou 10 dígitos).');
  }
  if (!ltuid || !ltoken) {
    throw new Error('Informe os cookies ltuid e ltoken para sincronizar a conta.');
  }

  const server = getServerRegion(uid);
  const headers = buildHoyolabHeaders({ uid, ltuid, ltoken, cookieToken: payload.cookieToken });

  const indexUrl = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/index?role_id=${uid}&server=${server}`;
  const noteUrl = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/dailyNote?role_id=${uid}&server=${server}`;

  const [indexRes, noteRes] = await Promise.all([
    fetch(indexUrl, { headers, cache: 'no-store' }),
    fetch(noteUrl, { headers, cache: 'no-store' })
  ]);

  const indexJson = await indexRes.json();
  const noteJson = await noteRes.json();

  if (indexJson.retcode !== 0 || !indexJson.data) {
    throw new Error(
      indexJson.message ||
        'Não foi possível autenticar com esses cookies (verifique se estão atualizados).'
    );
  }

  const data = indexJson.data;
  const role = data.role || {};
  const stats = data.stats || {};
  const avatars = Array.isArray(data.avatars) ? data.avatars : [];
  const noteData = noteJson.retcode === 0 ? noteJson.data : null;

  // Busca builds completas (artefatos, substatus, atributos e talentos) de TODOS os personagens da conta via HoYoLAB!
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allIds = avatars.map((av: any) => Number(av.id)).filter((id: number) => Number.isFinite(id) && id > 0);
  const detailMap = await fetchHoyolabCharacterDetails(
    { uid, ltuid, ltoken, cookieToken: payload.cookieToken },
    allIds
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const characters: CharacterBuild[] = avatars.map((av: any) => {
    const idStr = String(av.id);
    const cat = avatarCatalog[idStr];
    const iconBase = cat?.icon || '';
    const detail = detailMap.get(idStr);

    // Detecta skin (costume) equipada no jogo vinda da HoYoLAB e mapeia para arte oficial da skin!
    const equippedCostume =
      Array.isArray(av.costumes) && av.costumes.length > 0 ? av.costumes[0] : null;
    const costumeId = equippedCostume?.id ? String(equippedCostume.id) : '';
    const costumeMeta =
      costumeId && enkaChars[idStr]?.Costumes?.[costumeId]
        ? enkaChars[idStr].Costumes![costumeId]
        : undefined;

    const gachaSplash = costumeMeta?.art
      ? enkaAsset(costumeMeta.art)
      : iconBase
        ? enkaAsset(iconBase.replace('UI_AvatarIcon_', 'UI_Gacha_AvatarImg_'))
        : '';
    const enkaAvatar = costumeMeta?.icon
      ? enkaAsset(costumeMeta.icon)
      : equippedCostume?.icon
        ? String(equippedCostume.icon)
        : iconBase
          ? enkaAsset(iconBase)
          : '';

    return {
      id: idStr,
      name: String(av.name || cat?.name || 'Personagem'),
      element: normalizeElement(String(av.element || 'Hydro')),
      region: normalizeRegion(cat?.region),
      rarity: av.rarity === 4 ? 4 : 5,
      level: Number(av.level || 1),
      friendship: Number(av.fetter || 1),
      constellation: Number(av.actived_constellation_num || 0),
      constellationIcons: detail?.constellationIcons,
      constellationDetails: detail?.constellationDetails,
      talents: detail?.talents ?? null,
      talentIcons: detail?.talentIcons,
      talentDetails: detail?.talentDetails,
      splashUrl: gachaSplash || String(av.image || av.icon || ''),
      avatarUrl: enkaAvatar || String(av.icon || av.image || ''),
      weapon: {
        name: String(av.weapon?.name || detail?.weaponPatch?.name || 'Arma Equipada'),
        level: Number(av.weapon?.level || detail?.weaponPatch?.level || 1),
        refinement: Number(av.weapon?.affix_level || detail?.weaponPatch?.refinement || 1),
        rarity: Math.max(
          1,
          Math.min(5, Number(av.weapon?.rarity || detail?.weaponPatch?.rarity || 4))
        ) as 1 | 2 | 3 | 4 | 5,
        baseAtk: detail?.weaponPatch?.baseAtk ?? null,
        subStat: detail?.weaponPatch?.subStat || '',
        iconUrl: String(av.weapon?.icon || detail?.weaponPatch?.iconUrl || '')
      },
      stats: detail?.stats ?? null,
      artifacts: detail?.artifacts ?? []
    };
  });

  const rawExplorations = Array.isArray(data.world_explorations)
    ? data.world_explorations
    : [];

  const explorations = rawExplorations.map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (exp: any) => {
      const rawPct = Number(exp.exploration_percentage || 0);
      const percentage =
        rawPct > 100
          ? Math.min(100, Number((rawPct / 10).toFixed(1)))
          : Number(rawPct.toFixed(1));
      const rawAreas = Array.isArray(exp.area_exploration_list)
        ? exp.area_exploration_list
        : [];
      const rawOfferings = Array.isArray(exp.offerings) ? exp.offerings : [];
      const rawBosses = Array.isArray(exp.boss_list) ? exp.boss_list : [];
      const rawTribes = Array.isArray(exp.natan_reputation?.tribal_list)
        ? exp.natan_reputation.tribal_list
        : [];

      return {
        id: String(exp.id || exp.name),
        name: String(exp.name || 'Região'),
        percentage,
        level: Number(exp.level || 0),
        sevenStatueLevel: Number(exp.seven_statue_level || 0),
        parentId: Number(exp.parent_id || 0),
        iconUrl: exp.icon ? String(exp.icon) : undefined,
        backgroundUrl: exp.background_image ? String(exp.background_image) : undefined,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        areas: rawAreas.map((a: any) => {
          const ap = Number(a.exploration_percentage || 0);
          return {
            name: String(a.name || ''),
            percentage: ap > 100 ? Number((ap / 10).toFixed(1)) : Number(ap.toFixed(1))
          };
        }),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        offerings: rawOfferings.map((o: any) => ({
          name: String(o.name || ''),
          level: Number(o.level || 0),
          iconUrl: o.icon ? String(o.icon) : undefined
        })),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        bosses: rawBosses.map((b: any) => ({
          name: String(b.name || ''),
          killNum: Number(b.kill_num || 0)
        })),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        tribalReputation: rawTribes.map((t: any) => ({
          name: String(t.name || ''),
          level: Number(t.level || 0),
          iconUrl: t.icon ? String(t.icon) : undefined
        }))
      };
    }
  );

  const statsSummary = {
    activeDays: Number(stats.active_day_number || 0),
    wayPoints: Number(stats.way_point_number || 0),
    domains: Number(stats.domain_number || 0),
    luxuriousChests: Number(stats.luxurious_chest_number || 0),
    preciousChests: Number(stats.precious_chest_number || 0),
    exquisiteChests: Number(stats.exquisite_chest_number || 0),
    commonChests: Number(stats.common_chest_number || 0),
    remarkableChests: Number(stats.magic_chest_number || 0),
    anemoculi: Number(stats.anemoculus_number || 0),
    geoculi: Number(stats.geoculus_number || 0),
    electroculi: Number(stats.electroculus_number || 0),
    dendroculi: Number(stats.dendroculus_number || 0),
    hydroculi: Number(stats.hydroculus_number || 0),
    pyroculi: Number(stats.pyroculus_number || 0)
  };

  const roleCombat = stats?.role_combat || data?.role_combat;
  const theater =
    roleCombat && Number(roleCombat.max_round_id || 0) > 0
      ? `Ato ${roleCombat.max_round_id}`
      : undefined;

  const hardChallenge = stats?.hard_challenge || data?.hard_challenge;
  const stygian =
    hardChallenge && Number(hardChallenge.difficulty || 0) > 0
      ? `Dif. ${hardChallenge.difficulty}${hardChallenge.second ? ` · ${hardChallenge.second}s` : ''}`
      : undefined;

  return {
    uid,
    source: 'cookies',
    sourceLabel: 'HoYoLAB · Builds, Exploração & Resina em Tempo Real',
    nickname: String(role.nickname || 'Viajante'),
    level: Number(role.level || 1),
    worldLevel: Number(role.world_level || 0),
    signature: '',
    achievements: Number(stats.achievement_number || 0),
    abyss: String(stats.spiral_abyss || '—'),
    theater,
    stygian,
    characters,
    explorations,
    statsSummary,
    realtimeNote: noteData
      ? {
          currentResin: Number(noteData.current_resin || 0),
          maxResin: Number(noteData.max_resin || 200),
          resinRecoverySeconds: Number(noteData.resin_recovery_time || 0),
          finishedTaskNum: Number(noteData.finished_task_num || 0),
          totalTaskNum: Number(noteData.total_task_num || 4),
          expeditionFinished: Array.isArray(noteData.expeditions)
            ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
              noteData.expeditions.filter((e: any) => e.status === 'Finished').length
            : 0,
          expeditionTotal: Number(noteData.max_expedition_num || 5)
        }
      : undefined
  };
}

// ============================================================================
// CLONE COMPLETO DAS FERRAMENTAS OFICIAIS DA HOYOLAB
// (Notas em Tempo Real, Check-in Diário, Diário do Viajante, Abismo, Teatro)
// ============================================================================

export interface HoyolabDetailedNote {
  currentResin: number;
  maxResin: number;
  resinRecoverySeconds: number;
  currentHomeCoin: number;
  maxHomeCoin: number;
  homeCoinRecoverySeconds: number;
  finishedTaskNum: number;
  totalTaskNum: number;
  isExtraTaskRewardReceived: boolean;
  attendancePoints?: number;
  remainResinDiscountNum: number;
  resinDiscountNumLimit: number;
  transformer: {
    obtained: boolean;
    ready: boolean;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
  expeditions: Array<{
    avatarSideIcon: string;
    status: string;
    remainedTime: number;
  }>;
  maxExpeditionNum: number;
}

export interface HoyolabCheckinData {
  isSign: boolean;
  totalSignDay: number;
  today: string;
  monthLastDay: boolean;
  signCntMissed: number;
  month: number;
  awards: Array<{
    day: number;
    icon: string;
    name: string;
    cnt: number;
  }>;
}

export interface HoyolabDiaryData {
  month: number;
  optionalMonths: number[];
  nickname: string;
  dayPrimogems: number;
  dayMora: number;
  currentPrimogems: number;
  currentMora: number;
  lastPrimogems: number;
  lastMora: number;
  primogemsRate: number;
  moraRate: number;
  groups: Array<{
    actionId: number;
    action: string;
    num: number;
    percent: number;
  }>;
}

export interface HoyolabAbyssData {
  scheduleId: number;
  startTime: number;
  endTime: number;
  totalBattleTimes: number;
  totalWinTimes: number;
  maxFloor: string;
  totalStar: number;
  isUnlock: boolean;
  revealRank: Array<{ avatarId: number; avatarIcon: string; value: number; rarity: number }>;
  defeatRank: Array<{ avatarId: number; avatarIcon: string; value: number; rarity: number }>;
  damageRank: Array<{ avatarId: number; avatarIcon: string; value: number; rarity: number }>;
  takeDamageRank: Array<{ avatarId: number; avatarIcon: string; value: number; rarity: number }>;
  normalSkillRank: Array<{ avatarId: number; avatarIcon: string; value: number; rarity: number }>;
  energySkillRank: Array<{ avatarId: number; avatarIcon: string; value: number; rarity: number }>;
  floors: Array<{
    index: number;
    star: number;
    maxStar: number;
    isUnlock: boolean;
    levels: Array<{
      index: number;
      star: number;
      maxStar: number;
      battles: Array<{
        index: number;
        timestamp: string;
        avatars: Array<{ id: number; icon: string; level: number; rarity: number }>;
      }>;
    }>;
  }>;
}

export interface HoyolabTheaterData {
  hasData: boolean;
  hasDetailData: boolean;
  scheduleId: number;
  startTime: number;
  endTime: number;
  difficultyId: number;
  maxRoundId: number;
  heraldry: number;
  getMedalRoundList: number[];
  coinNum: number;
  avatarCastNum: number;
  totalUseTime: number;
  rounds: Array<{
    roundId: number;
    isGetMedal: boolean;
    finishTime: number;
    avatars: Array<{ avatarId: number; name: string; image: string; element: string; level: number; rarity: number }>;
  }>;
}

const SOL_ACT_ID = 'e202102251931481';

function buildSolHeaders(payload: HoyolabCookiePayload): Record<string, string> {
  return {
    ...buildHoyolabHeaders(payload),
    Origin: 'https://act.hoyolab.com',
    Referer: 'https://act.hoyolab.com/'
  };
}

export async function fetchHoyolabDetailedNote(
  payload: HoyolabCookiePayload
): Promise<HoyolabDetailedNote> {
  const server = getServerRegion(payload.uid);
  const url = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/dailyNote?role_id=${payload.uid}&server=${server}`;
  const res = await fetch(url, { headers: buildHoyolabHeaders(payload), cache: 'no-store' });
  const json = await res.json();
  if (json.retcode !== 0 || !json.data) {
    throw new Error(json.message || 'Não foi possível carregar Notas em Tempo Real.');
  }
  const d = json.data;
  const rt = d.transformer?.recovery_time || {};
  const expeditions = Array.isArray(d.expeditions) ? d.expeditions : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const attendanceList = Array.isArray(d.daily_task?.attendance_rewards)
    ? d.daily_task.attendance_rewards
    : [];
  const attendancePoints =
    typeof d.daily_task?.stored_attendance === 'string' || typeof d.daily_task?.stored_attendance === 'number'
      ? Number(d.daily_task.stored_attendance)
      : attendanceList.length > 0
        ? attendanceList.length
        : undefined;

  return {
    currentResin: Number(d.current_resin || 0),
    maxResin: Number(d.max_resin || 200),
    resinRecoverySeconds: Number(d.resin_recovery_time || 0),
    currentHomeCoin: Number(d.current_home_coin || 0),
    maxHomeCoin: Number(d.max_home_coin || 2400),
    homeCoinRecoverySeconds: Number(d.home_coin_recovery_time || 0),
    finishedTaskNum: Number(d.finished_task_num || 0),
    totalTaskNum: Number(d.total_task_num || 4),
    isExtraTaskRewardReceived: Boolean(d.is_extra_task_reward_received),
    attendancePoints: Number.isFinite(attendancePoints) ? attendancePoints : undefined,
    remainResinDiscountNum: Number(d.remain_resin_discount_num || 0),
    resinDiscountNumLimit: Number(d.resin_discount_num_limit || 3),
    transformer: {
      obtained: Boolean(d.transformer?.obtained),
      ready: Boolean(rt.reached),
      day: Number(rt.Day || 0),
      hour: Number(rt.Hour || 0),
      minute: Number(rt.Minute || 0),
      second: Number(rt.Second || 0)
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expeditions: expeditions.map((e: any) => ({
      avatarSideIcon: String(e.avatar_side_icon || ''),
      status: String(e.status || ''),
      remainedTime: Number(e.remained_time || 0)
    })),
    maxExpeditionNum: Number(d.max_expedition_num || 5)
  };
}

export async function fetchHoyolabCheckinData(
  payload: HoyolabCookiePayload
): Promise<HoyolabCheckinData> {
  const headers = buildSolHeaders(payload);
  const [infoRes, homeRes] = await Promise.all([
    fetch(`https://sg-hk4e-api.hoyolab.com/event/sol/info?act_id=${SOL_ACT_ID}&lang=pt-pt`, {
      headers,
      cache: 'no-store'
    }),
    fetch(`https://sg-hk4e-api.hoyolab.com/event/sol/home?act_id=${SOL_ACT_ID}&lang=pt-pt`, {
      headers,
      cache: 'no-store'
    })
  ]);
  const infoJson = await infoRes.json();
  const homeJson = await homeRes.json();
  if (infoJson.retcode !== 0 || !infoJson.data) {
    throw new Error(infoJson.message || 'Não foi possível verificar o Check-in Diário.');
  }
  const info = infoJson.data;
  const home = homeJson.data || {};
  const rawAwards = Array.isArray(home.awards) ? home.awards : [];
  return {
    isSign: Boolean(info.is_sign),
    totalSignDay: Number(info.total_sign_day || 0),
    today: String(info.today || ''),
    monthLastDay: Boolean(info.month_last_day),
    signCntMissed: Number(info.sign_cnt_missed || 0),
    month: Number(home.month || new Date().getMonth() + 1),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    awards: rawAwards.map((a: any, idx: number) => ({
      day: idx + 1,
      icon: String(a.icon || ''),
      name: String(a.name || ''),
      cnt: Number(a.cnt || 0)
    }))
  };
}

export async function claimHoyolabDailyCheckin(
  payload: HoyolabCookiePayload
): Promise<{ claimed: boolean; alreadySigned?: boolean; message: string; code?: string }> {
  const headers = buildSolHeaders(payload);
  const res = await fetch(
    `https://sg-hk4e-api.hoyolab.com/event/sol/sign?lang=pt-pt`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ act_id: SOL_ACT_ID }),
      cache: 'no-store'
    }
  );
  const json = await res.json();
  if (json.retcode === -5003) {
    return { claimed: false, alreadySigned: true, message: 'Você já fez o check-in hoje!' };
  }
  if (json.retcode !== 0) {
    throw new Error(json.message || 'Não foi possível resgatar o check-in na HoYoLAB.');
  }
  if (json.data?.gt_result?.is_risk || json.data?.gt_result?.success === 0) {
    return {
      claimed: false,
      message: 'A HoYoLAB pediu verificação anti-bot (CAPTCHA). Resgate diretamente pelo app/site oficial da HoYoLAB.'
    };
  }
  return {
    claimed: true,
    message: 'Check-in diário resgatado com sucesso! As recompensas chegarão no seu correio do jogo.'
  };
}

export async function fetchHoyolabTravelerDiary(
  payload: HoyolabCookiePayload,
  month = 0
): Promise<HoyolabDiaryData> {
  const server = getServerRegion(payload.uid);
  const url = `https://sg-hk4e-api.hoyolab.com/event/ysledgeros/month_info?month=${month}&uid=${payload.uid}&region=${server}&lang=pt-pt`;
  const res = await fetch(url, { headers: buildSolHeaders(payload), cache: 'no-store' });
  const json = await res.json();
  if (json.retcode !== 0 || !json.data) {
    throw new Error(json.message || 'Não foi possível carregar o Diário do Viajante.');
  }
  const d = json.data;
  const md = d.month_data || {};
  const dd = d.day_data || {};
  const groups = Array.isArray(md.group_by) ? md.group_by : [];
  return {
    month: Number(d.data_month || month),
    optionalMonths: Array.isArray(d.optional_month) ? d.optional_month.map(Number) : [],
    nickname: String(d.nickname || ''),
    dayPrimogems: Number(dd.current_primogems || 0),
    dayMora: Number(dd.current_mora || 0),
    currentPrimogems: Number(md.current_primogems || 0),
    currentMora: Number(md.current_mora || 0),
    lastPrimogems: Number(md.last_primogems || 0),
    lastMora: Number(md.last_mora || 0),
    primogemsRate: Number(md.primogems_rate || 0),
    moraRate: Number(md.mora_rate || 0),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    groups: groups.map((g: any) => ({
      actionId: Number(g.action_id || 0),
      action: String(g.action || 'Outros'),
      num: Number(g.num || 0),
      percent: Number(g.percent || 0)
    }))
  };
}

export async function fetchHoyolabSpiralAbyss(
  payload: HoyolabCookiePayload,
  scheduleType: 1 | 2 = 1
): Promise<HoyolabAbyssData> {
  const server = getServerRegion(payload.uid);
  const url = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/spiralAbyss?role_id=${payload.uid}&server=${server}&schedule_type=${scheduleType}`;
  const res = await fetch(url, { headers: buildHoyolabHeaders(payload), cache: 'no-store' });
  const json = await res.json();
  if (json.retcode !== 0 || !json.data) {
    throw new Error(json.message || 'Não foi possível carregar o Abismo Espiral.');
  }
  const d = json.data;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRank = (arr: any) =>
    Array.isArray(arr)
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        arr.slice(0, 4).map((r: any) => ({
          avatarId: Number(r.avatar_id || 0),
          avatarIcon: String(r.avatar_icon || ''),
          value: Number(r.value || 0),
          rarity: Number(r.rarity || 5)
        }))
      : [];

  return {
    scheduleId: Number(d.schedule_id || 0),
    startTime: Number(d.start_time || 0),
    endTime: Number(d.end_time || 0),
    totalBattleTimes: Number(d.total_battle_times || 0),
    totalWinTimes: Number(d.total_win_times || 0),
    maxFloor: String(d.max_floor || '0-0'),
    totalStar: Number(d.total_star || 0),
    isUnlock: Boolean(d.is_unlock),
    revealRank: mapRank(d.reveal_rank),
    defeatRank: mapRank(d.defeat_rank),
    damageRank: mapRank(d.damage_rank),
    takeDamageRank: mapRank(d.take_damage_rank),
    normalSkillRank: mapRank(d.normal_skill_rank),
    energySkillRank: mapRank(d.energy_skill_rank),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    floors: (Array.isArray(d.floors) ? d.floors : []).map((f: any) => ({
      index: Number(f.index || 0),
      star: Number(f.star || 0),
      maxStar: Number(f.max_star || 9),
      isUnlock: Boolean(f.is_unlock),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      levels: (Array.isArray(f.levels) ? f.levels : []).map((l: any) => ({
        index: Number(l.index || 0),
        star: Number(l.star || 0),
        maxStar: Number(l.max_star || 3),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        battles: (Array.isArray(l.battles) ? l.battles : []).map((b: any) => ({
          index: Number(b.index || 0),
          timestamp: String(b.timestamp || ''),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          avatars: (Array.isArray(b.avatars) ? b.avatars : []).map((a: any) => ({
            id: Number(a.id || 0),
            icon: String(a.icon || ''),
            level: Number(a.level || 1),
            rarity: Number(a.rarity || 5)
          }))
        }))
      }))
    }))
  };
}

export async function fetchHoyolabTheater(
  payload: HoyolabCookiePayload
): Promise<HoyolabTheaterData> {
  const server = getServerRegion(payload.uid);
  const url = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/role_combat?role_id=${payload.uid}&server=${server}&need_detail=true`;
  const res = await fetch(url, { headers: buildHoyolabHeaders(payload), cache: 'no-store' });
  const json = await res.json();
  if (json.retcode !== 0 || !json.data) {
    throw new Error(json.message || 'Não foi possível carregar o Teatro Imaginário.');
  }
  const list = Array.isArray(json.data.data) ? json.data.data : [];
  const current = list[0];
  if (!current) {
    return {
      hasData: false,
      hasDetailData: false,
      scheduleId: 0,
      startTime: 0,
      endTime: 0,
      difficultyId: 0,
      maxRoundId: 0,
      heraldry: 0,
      getMedalRoundList: [],
      coinNum: 0,
      avatarCastNum: 0,
      totalUseTime: 0,
      rounds: []
    };
  }
  const stat = current.stat || {};
  const roundsRaw = Array.isArray(current.detail?.rounds_data)
    ? current.detail.rounds_data
    : [];
  return {
    hasData: Boolean(current.has_data),
    hasDetailData: Boolean(current.has_detail_data),
    scheduleId: Number(current.schedule?.schedule_id || 0),
    startTime: Number(current.schedule?.start_time || 0),
    endTime: Number(current.schedule?.end_time || 0),
    difficultyId: Number(stat.difficulty_id || 0),
    maxRoundId: Number(stat.max_round_id || 0),
    heraldry: Number(stat.heraldry || 0),
    getMedalRoundList: Array.isArray(stat.get_medal_round_list)
      ? stat.get_medal_round_list.map(Number)
      : [],
    coinNum: Number(stat.coin_num || 0),
    avatarCastNum: Number(stat.avatar_cast_num || 0),
    totalUseTime: Number(stat.total_use_time || 0),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rounds: roundsRaw.map((r: any) => ({
      roundId: Number(r.round_id || 0),
      isGetMedal: Boolean(r.is_get_medal),
      finishTime: Number(r.finish_time || 0),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      avatars: (Array.isArray(r.avatars) ? r.avatars : []).map((a: any) => ({
        avatarId: Number(a.avatar_id || 0),
        name: String(a.name || ''),
        image: String(a.image || ''),
        element: String(a.element || ''),
        level: Number(a.level || 1),
        rarity: Number(a.rarity || 5)
      }))
    }))
  };
}

export interface HoyolabStygianChallenge {
  name: string;
  second: number;
  monsterName?: string;
  monsterIcon?: string;
  monsterLevel?: number;
  teams: Array<{
    avatarId: number;
    name: string;
    element: string;
    image: string;
    level: number;
    rarity: number;
  }>;
  bestAvatar?: {
    avatarId: number;
    name: string;
    image: string;
    value: string;
  };
}

export interface HoyolabStygianData {
  isUnlock: boolean;
  hasData: boolean;
  scheduleName: string;
  startTime: number;
  endTime: number;
  difficulty: number;
  second: number;
  single: HoyolabStygianChallenge[];
}

export async function fetchHoyolabHardChallenge(
  payload: HoyolabCookiePayload
): Promise<HoyolabStygianData> {
  const server = getServerRegion(payload.uid);
  const url = `https://bbs-api-os.hoyolab.com/game_record/genshin/api/hard_challenge?role_id=${payload.uid}&server=${server}&need_detail=true`;
  const res = await fetch(url, { headers: buildHoyolabHeaders(payload), cache: 'no-store' });
  const json = await res.json();
  if (json.retcode !== 0 || !json.data) {
    throw new Error(json.message || 'Não foi possível carregar o Confronto.');
  }

  const list = Array.isArray(json.data.data) ? json.data.data : [];
  const current = list[0] || json.data;
  const schedule = current?.schedule || json.data?.schedule || json.data?.season || {};
  const singleBest = current?.single?.best || current?.best || {};
  const rawChallenges = Array.isArray(current?.single?.challenge)
    ? current.single.challenge
    : Array.isArray(current?.single_player)
      ? current.single_player
      : [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapChallenge = (c: any): HoyolabStygianChallenge => {
    const rawTeams = Array.isArray(c?.teams) ? c.teams : [];
    const monster = c?.monster || {};
    const bestRaw = Array.isArray(c?.best_avatar) ? c.best_avatar[0] : c?.best_character;
    return {
      name: String(c?.name || monster?.name || 'Desafio'),
      second: Number(c?.second || 0),
      monsterName: monster?.name ? String(monster.name) : undefined,
      monsterIcon: monster?.icon ? String(monster.icon) : undefined,
      monsterLevel: monster?.level ? Number(monster.level) : undefined,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      teams: rawTeams.map((a: any) => ({
        avatarId: Number(a?.avatar_id || a?.id || 0),
        name: String(a?.name || ''),
        element: String(a?.element || ''),
        image: String(a?.image || a?.icon || ''),
        level: Number(a?.level || 1),
        rarity: Number(a?.rarity || 5)
      })),
      bestAvatar: bestRaw
        ? {
            avatarId: Number(bestRaw?.avatar_id || bestRaw?.id || 0),
            name: String(bestRaw?.name || ''),
            image: String(bestRaw?.image || bestRaw?.icon || ''),
            value: String(bestRaw?.dps || bestRaw?.value || '')
          }
        : undefined
    };
  };

  return {
    isUnlock: Boolean(json.data?.is_unlock ?? true),
    hasData: Boolean(current?.single?.has_data ?? current?.has_data ?? rawChallenges.length > 0),
    scheduleName: String(schedule?.name || 'Temporada Atual'),
    startTime: Number(schedule?.start_time || 0),
    endTime: Number(schedule?.end_time || 0),
    difficulty: Number(singleBest?.difficulty || current?.difficulty || 0),
    second: Number(singleBest?.second || current?.second || 0),
    single: rawChallenges.map(mapChallenge)
  };
}
