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
