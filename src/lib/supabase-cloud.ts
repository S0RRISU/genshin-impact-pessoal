import { supabase } from '@/lib/supabase';
import { parseEnkaPayload } from '@/lib/enka-parser';
import { enkaAsset } from '@/lib/assets';
import charactersStore from '@/lib/enka-store/characters.json';
import yattaAvatars from '@/lib/enka-store/yatta-avatar-pt.json';
import yattaWeapons from '@/lib/enka-store/yatta-weapon-pt.json';
import type {
  CharacterBuild,
  CharacterGoal,
  ElementType,
  PlayerProfile,
  RegionExploration,
  WishBanner,
  WishEntry
} from '@/types/nexus';

interface YattaAvatarCatalogItem {
  id: number;
  rank: number;
  name: string;
  element: string | null;
  region?: string | null;
  icon: string;
}

interface YattaWeaponCatalogItem {
  id: number;
  rank: number;
  name: string;
  icon: string;
}

interface EnkaCharCatalogEntry {
  Element?: string;
  SideIconName?: string;
  QualityType?: string;
}

const avatarCatalog = (
  yattaAvatars as unknown as { data: { items: Record<string, YattaAvatarCatalogItem> } }
).data.items;

const weaponCatalog = (
  yattaWeapons as unknown as { data: { items: Record<string, YattaWeaponCatalogItem> } }
).data.items;

const enkaCatalog = charactersStore as unknown as Record<string, EnkaCharCatalogEntry>;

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

export interface CloudGameAccountSummary {
  id: string;
  uid: string;
  nickname: string;
  adventureRank: number | null;
  isPrimary: boolean;
}

export interface CloudHydrationResult {
  accounts: CloudGameAccountSummary[];
  profile: PlayerProfile | null;
  wishes: Record<WishBanner, WishEntry[]> | null;
  goals: CharacterGoal[] | null;
  redeemedCodes: Record<string, boolean> | null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function normalizeElement(raw: unknown): ElementType {
  const s = String(raw || '').toLowerCase();
  if (s.includes('pyro') || s.includes('fire')) return 'Pyro';
  if (s.includes('hydro') || s.includes('water')) return 'Hydro';
  if (s.includes('cryo') || s.includes('ice')) return 'Cryo';
  if (s.includes('electro') || s.includes('electric')) return 'Electro';
  if (s.includes('anemo') || s.includes('wind')) return 'Anemo';
  if (s.includes('dendro') || s.includes('grass')) return 'Dendro';
  return 'Geo';
}

function extractExplorations(payload: unknown): RegionExploration[] {
  const list = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.world_explorations)
      ? payload.world_explorations
      : isRecord(payload) && Array.isArray(payload.explorations)
        ? payload.explorations
        : [];

  return list
    .filter(isRecord)
    .map((item, idx): RegionExploration => {
      const rawPct = Number(
        item.exploration_percentage ?? item.percentage ?? item.percent ?? 0
      );
      const percentage =
        rawPct > 100
          ? Math.min(100, Math.round((rawPct / 10) * 10) / 10)
          : Math.round(rawPct * 10) / 10;

      const rawAreas = Array.isArray(item.area_exploration_list)
        ? item.area_exploration_list
        : [];
      const areas = rawAreas.filter(isRecord).map((a) => {
        const ap = Number(a.exploration_percentage ?? 0);
        return {
          name: String(a.name || ''),
          percentage:
            ap > 100 ? Math.min(100, Math.round((ap / 10) * 10) / 10) : Math.round(ap * 10) / 10
        };
      });

      const rawOfferings = Array.isArray(item.offerings) ? item.offerings : [];
      const offerings = rawOfferings.filter(isRecord).map((o) => ({
        name: String(o.name || ''),
        level: Number(o.level ?? 0),
        iconUrl: typeof o.icon === 'string' && o.icon ? o.icon : undefined
      }));

      const rawBosses = Array.isArray(item.boss_list) ? item.boss_list : [];
      const bosses = rawBosses.filter(isRecord).map((b) => ({
        name: String(b.name || ''),
        killNum: Number(b.kill_num ?? 0)
      }));

      const natanRep = isRecord(item.natan_reputation) ? item.natan_reputation : null;
      const rawTribes =
        natanRep && Array.isArray(natanRep.tribal_list) ? natanRep.tribal_list : [];
      const tribalReputation = rawTribes.filter(isRecord).map((t) => ({
        name: String(t.name || ''),
        level: Number(t.level ?? 0),
        iconUrl: typeof t.icon === 'string' && t.icon ? t.icon : undefined
      }));

      return {
        id: String(item.id ?? idx),
        name: String(item.name || item.region || `Região ${idx + 1}`),
        percentage,
        level: Number(item.level ?? item.reputation_level ?? 0),
        sevenStatueLevel: Number(item.seven_statue_level ?? 0),
        parentId: Number(item.parent_id ?? 0),
        iconUrl: typeof item.icon === 'string' && item.icon ? item.icon : undefined,
        coverUrl: typeof item.cover === 'string' && item.cover ? item.cover : undefined,
        backgroundUrl:
          typeof item.background_image === 'string' && item.background_image
            ? item.background_image
            : undefined,
        areas,
        offerings,
        bosses,
        tribalReputation
      };
    })
    .filter((r) => Boolean(r.name));
}

export async function loadUserCloudData(
  userId: string
): Promise<CloudHydrationResult> {
  if (!supabase) {
    throw new Error('Conexão com a nuvem não está configurada.');
  }

  const { data: accountRows, error: accErr } = await supabase
    .from('game_accounts')
    .select('id, genshin_uid, nickname, adventure_rank, is_primary')
    .eq('user_id', userId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true });

  if (accErr) {
    throw new Error('Não foi possível ler suas contas vinculadas na nuvem.');
  }

  const accounts: CloudGameAccountSummary[] = (accountRows || []).map((row) => ({
    id: String(row.id),
    uid: String(row.genshin_uid),
    nickname: String(row.nickname || '').trim() || `UID ${row.genshin_uid}`,
    adventureRank:
      typeof row.adventure_rank === 'number' ? row.adventure_rank : null,
    isPrimary: Boolean(row.is_primary)
  }));

  const primary = accounts[0];
  if (!primary) {
    return { accounts: [], profile: null, wishes: null, goals: null, redeemedCodes: null };
  }

  const [snapshotsRes, recordsRes, charsRes, statesRes, wishesRes] =
    await Promise.all([
      supabase
        .from('account_source_snapshots')
        .select('source, payload_jsonb, fetched_at')
        .eq('game_account_id', primary.id),
      supabase
        .from('account_records')
        .select('record_type, period_key, payload_jsonb')
        .eq('game_account_id', primary.id),
      supabase
        .from('characters')
        .select('id, genshin_character_id, name, element, rarity')
        .eq('game_account_id', primary.id),
      supabase
        .from('character_source_states')
        .select('character_id, level, constellation, friendship_level, equipment_jsonb, extra_data_jsonb')
        .eq('game_account_id', primary.id)
        .eq('source', 'hoyolab'),
      supabase
        .from('wish_records')
        .select('uigf_wish_id, gacha_type, item_name, rank_type, pity_count, pulled_at')
        .eq('game_account_id', primary.id)
        .order('pulled_at', { ascending: false })
        .limit(400)
    ]);

  const snapshots = snapshotsRes.data || [];
  const records = recordsRes.data || [];

  // 1. Base do perfil vinda do snapshot Enka salvo na nuvem (se existir)
  const enkaSnap = snapshots.find((s) => s.source === 'enka' && s.payload_jsonb);
  let profile: PlayerProfile | null = null;

  if (enkaSnap && enkaSnap.payload_jsonb) {
    try {
      profile = parseEnkaPayload(enkaSnap.payload_jsonb, primary.uid, 'uid');
      profile.sourceLabel = 'Conta na Nuvem';
    } catch {
      profile = null;
    }
  }

  // 2. Complementa com registros reais de exploração e estatísticas da nuvem
  const explorationRec = records.find(
    (r) => r.record_type === 'exploration' && r.period_key === 'current'
  );
  const statsRec = records.find(
    (r) => r.record_type === 'statistics' && r.period_key === 'current'
  );
  const explorations = explorationRec
    ? extractExplorations(explorationRec.payload_jsonb)
    : [];

  const statsPayload = isRecord(statsRec?.payload_jsonb)
    ? statsRec.payload_jsonb
    : null;

  if (!profile) {
    const achievements = Number(
      statsPayload?.achievement_number ?? statsPayload?.achievements ?? 0
    );
    const abyss =
      typeof statsPayload?.spiral_abyss === 'string'
        ? statsPayload.spiral_abyss
        : '—';
    profile = {
      uid: primary.uid,
      source: 'cookies',
      sourceLabel: 'Conta na Nuvem',
      nickname: primary.nickname,
      level: primary.adventureRank ?? 0,
      worldLevel: 0,
      signature: '',
      achievements,
      abyss,
      characters: [],
      explorations
    };
  } else if (explorations.length > 0) {
    profile.explorations = explorations;
  }

  // 3. Adiciona personagens reais da conta na nuvem que não estejam na vitrine (sem fabricar stats)
  const stateByCharId = new Map<string, Record<string, unknown>>();
  for (const st of statesRes.data || []) {
    stateByCharId.set(String(st.character_id), st as Record<string, unknown>);
  }

  const existingIds = new Set(profile.characters.map((c) => c.id));
  const extraChars: CharacterBuild[] = [];

  for (const ch of charsRes.data || []) {
    const gid = String(ch.genshin_character_id);
    if (existingIds.has(gid)) continue;
    const st = stateByCharId.get(String(ch.id));
    const extra = isRecord(st?.extra_data_jsonb) ? st.extra_data_jsonb : {};
    const raw = isRecord(extra.raw) ? extra.raw : {};
    const equip = isRecord(st?.equipment_jsonb) ? st.equipment_jsonb : {};
    const rawWeapon = isRecord(equip.weapon)
      ? equip.weapon
      : isRecord(raw.weapon)
        ? raw.weapon
        : null;

    const yattaMeta = avatarCatalog[gid];
    const enkaMeta = enkaCatalog[gid];

    const baseAvatarIcon =
      yattaMeta?.icon ||
      (enkaMeta?.SideIconName
        ? enkaMeta.SideIconName.replace('_Side_', '_')
        : '');

    // Respeita skin (costume) equipada caso exista no snapshot salvo da conta!
    const rawCostumes = Array.isArray(raw.costumes)
      ? (raw.costumes as Array<{ id?: number | string; icon?: string }>)
      : [];
    const costumeId = raw.costumeId
      ? String(raw.costumeId)
      : rawCostumes[0]?.id
        ? String(rawCostumes[0].id)
        : '';
    const enkaCostumes = (
      enkaMeta as unknown as { Costumes?: Record<string, { icon?: string; art?: string }> }
    )?.Costumes;
    const costumeMeta = costumeId && enkaCostumes?.[costumeId] ? enkaCostumes[costumeId] : undefined;

    const catalogAvatarUrl = costumeMeta?.icon
      ? enkaAsset(costumeMeta.icon)
      : rawCostumes[0]?.icon
        ? String(rawCostumes[0].icon)
        : baseAvatarIcon
          ? enkaAsset(baseAvatarIcon)
          : '';
    const catalogSplashUrl = costumeMeta?.art
      ? enkaAsset(costumeMeta.art)
      : baseAvatarIcon
        ? enkaAsset(baseAvatarIcon.replace('UI_AvatarIcon_', 'UI_Gacha_AvatarImg_'))
        : '';

    const avatarUrl =
      catalogAvatarUrl ||
      (typeof raw.icon === 'string' && raw.icon.startsWith('http')
        ? raw.icon
        : typeof raw.image === 'string' && raw.image.startsWith('http')
          ? raw.image
          : enkaAsset('UI_AvatarIcon_PlayerGirl'));

    const splashUrl =
      catalogSplashUrl ||
      (typeof raw.image === 'string' && raw.image.startsWith('http')
        ? raw.image
        : avatarUrl);

    const rawWepId = rawWeapon?.id ? String(rawWeapon.id) : '';
    const yattaWep = rawWepId ? weaponCatalog[rawWepId] : undefined;
    const weaponIconUrl =
      (yattaWep?.icon ? enkaAsset(yattaWep.icon) : '') ||
      (typeof rawWeapon?.icon === 'string' && rawWeapon.icon.startsWith('http')
        ? rawWeapon.icon
        : enkaAsset('UI_EquipIcon_Sword_Blunt'));

    extraChars.push({
      id: gid,
      name: yattaMeta?.name || String(ch.name || `Personagem ${gid}`),
      element: normalizeElement(yattaMeta?.element || enkaMeta?.Element || ch.element),
      region: normalizeRegion(yattaMeta?.region),
      rarity:
        yattaMeta?.rank === 4 || Number(ch.rarity) === 4 ? 4 : 5,
      level: Number(st?.level ?? raw.level ?? 1),
      friendship: Number(st?.friendship_level ?? raw.fetter ?? 0),
      constellation: Number(st?.constellation ?? raw.actived_constellation_num ?? 0),
      talents: null,
      splashUrl,
      avatarUrl,
      weapon: {
        name: yattaWep?.name || String(rawWeapon?.name || 'Arma equipada'),
        level: Number(rawWeapon?.level ?? 1),
        refinement: Number(rawWeapon?.affix_level ?? rawWeapon?.refinement ?? 1),
        rarity: (Math.min(5, Math.max(1, Number(yattaWep?.rank ?? rawWeapon?.rarity ?? 4))) as
          | 1
          | 2
          | 3
          | 4
          | 5),
        baseAtk: null,
        subStat: 'Sincronizado na nuvem',
        iconUrl: weaponIconUrl
      },
      stats: null,
      artifacts: []
    });
  }

  if (extraChars.length > 0) {
    profile.characters = [...profile.characters, ...extraChars];
  }

  // 4. Desejos salvos na nuvem
  let wishes: Record<WishBanner, WishEntry[]> | null = null;
  if (wishesRes.data && wishesRes.data.length > 0) {
    const grouped: Record<WishBanner, WishEntry[]> = {
      character: [],
      weapon: [],
      standard: []
    };
    for (const w of wishesRes.data) {
      const gt = String(w.gacha_type || '');
      const banner: WishBanner =
        gt === '302' ? 'weapon' : gt === '200' ? 'standard' : 'character';
      const r = Number(w.rank_type);
      const rarity: 3 | 4 | 5 = r === 5 ? 5 : r === 4 ? 4 : 3;
      grouped[banner].push({
        id: String(w.uigf_wish_id),
        name: String(w.item_name || 'Item'),
        rarity,
        pity: Number(w.pity_count ?? 1),
        date: String(w.pulled_at || '').slice(0, 10)
      });
    }
    wishes = grouped;
  }

  // 5. Metas salvas na nuvem (sincronizadas entre dispositivos)
  const goalsRec = records.find(
    (r) => r.record_type === 'goals' && r.period_key === 'current'
  );
  const goalsPayload = isRecord(goalsRec?.payload_jsonb) ? goalsRec.payload_jsonb : null;
  const goals = Array.isArray(goalsPayload?.goals)
    ? (goalsPayload.goals as CharacterGoal[])
    : null;

  // 6. Códigos de resgate marcados pelo usuário (sincronizados entre dispositivos)
  const codesRec = records.find(
    (r) => r.record_type === 'redeemed_codes' && r.period_key === 'current'
  );
  const codesPayload = isRecord(codesRec?.payload_jsonb) ? codesRec.payload_jsonb : null;
  const redeemedCodes = isRecord(codesPayload?.codes)
    ? (codesPayload.codes as Record<string, boolean>)
    : null;

  return { accounts, profile, wishes, goals, redeemedCodes };
}

export async function saveCloudRedeemedCodes(
  userId: string,
  codes: Record<string, boolean>
): Promise<void> {
  if (!supabase) return;
  const { data: accountRows } = await supabase
    .from('game_accounts')
    .select('id')
    .eq('user_id', userId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(1);

  const gameAccountId = accountRows?.[0]?.id;
  if (!gameAccountId) return;

  const { data: existing } = await supabase
    .from('account_records')
    .select('id')
    .eq('game_account_id', gameAccountId)
    .eq('record_type', 'redeemed_codes')
    .eq('period_key', 'current')
    .limit(1);

  if (existing && existing.length > 0) {
    await supabase
      .from('account_records')
      .update({
        payload_jsonb: { codes },
        updated_at: new Date().toISOString()
      })
      .eq('id', existing[0].id);
  } else {
    await supabase.from('account_records').insert({
      game_account_id: gameAccountId,
      record_type: 'redeemed_codes',
      period_key: 'current',
      payload_jsonb: { codes }
    });
  }
}

export async function saveCloudGoals(
  userId: string,
  goals: CharacterGoal[]
): Promise<void> {
  if (!supabase) return;
  const { data: accountRows } = await supabase
    .from('game_accounts')
    .select('id')
    .eq('user_id', userId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(1);

  const gameAccountId = accountRows?.[0]?.id;
  if (!gameAccountId) return;

  const { data: existing } = await supabase
    .from('account_records')
    .select('id')
    .eq('game_account_id', gameAccountId)
    .eq('record_type', 'goals')
    .eq('period_key', 'current')
    .limit(1);

  if (existing && existing.length > 0) {
    await supabase
      .from('account_records')
      .update({
        payload_jsonb: { goals },
        updated_at: new Date().toISOString()
      })
      .eq('id', existing[0].id);
  } else {
    await supabase.from('account_records').insert({
      game_account_id: gameAccountId,
      record_type: 'goals',
      period_key: 'current',
      payload_jsonb: { goals }
    });
  }
}
