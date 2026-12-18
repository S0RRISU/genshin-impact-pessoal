import { NextResponse } from 'next/server';
import { enkaAsset } from '@/lib/assets';
import yattaAvatarsLocal from '@/lib/enka-store/yatta-avatar-pt.json';
import yattaWeaponsLocal from '@/lib/enka-store/yatta-weapon-pt.json';
import yattaRelicsLocal from '@/lib/enka-store/yatta-reliquary-pt.json';

export interface LiveCatalogAvatar {
  id: string;
  name: string;
  rank: number;
  element?: string;
  weaponType?: string;
  avatarUrl: string;
  release?: number;
  isNew?: boolean;
}

export interface LiveCatalogWeapon {
  id: string;
  name: string;
  route?: string;
  rank: number;
  weaponType?: string;
  iconUrl: string;
  isNew?: boolean;
}

export interface LiveCatalogRelic {
  id: string;
  name: string;
  maxRarity: number;
  iconUrl: string;
  twoPc: string;
  fourPc: string;
  sortOrder: number;
  isNew?: boolean;
}

interface RawYattaAvatar {
  id: number;
  name: string;
  rank?: number;
  element?: string;
  weaponType?: string;
  icon: string;
  release?: number;
}

interface RawYattaWeapon {
  id: number;
  name: string;
  route?: string;
  rank?: number;
  type?: string;
  icon: string;
}

interface RawYattaRelic {
  id: number;
  name: string;
  levelList?: number[];
  affixList?: Record<string, string>;
  icon: string;
  sortOrder?: number;
}

function inferWeaponTypeFromId(id: string): string | undefined {
  if (id.startsWith('11')) return 'WEAPON_SWORD_ONE_HAND';
  if (id.startsWith('12')) return 'WEAPON_CLAYMORE';
  if (id.startsWith('13')) return 'WEAPON_POLE';
  if (id.startsWith('14')) return 'WEAPON_CATALYST';
  if (id.startsWith('15')) return 'WEAPON_BOW';
  return undefined;
}

function normalizeAvatars(items: Record<string, RawYattaAvatar>): LiveCatalogAvatar[] {
  return Object.values(items)
    .filter((a) => a && a.name && a.icon)
    .map((a) => ({
      id: String(a.id),
      name: a.name,
      rank: a.rank || 4,
      element: a.element,
      weaponType: a.weaponType,
      avatarUrl: enkaAsset(a.icon),
      release: a.release
    }));
}

function normalizeWeapons(items: Record<string, RawYattaWeapon>): LiveCatalogWeapon[] {
  return Object.values(items)
    .filter((w) => w && w.name && w.icon && (w.rank || 3) >= 4)
    .map((w) => {
      const idStr = String(w.id);
      return {
        id: idStr,
        name: w.name,
        route: w.route,
        rank: w.rank || 4,
        weaponType: w.type || inferWeaponTypeFromId(idStr),
        iconUrl: enkaAsset(w.icon)
      };
    });
}

function normalizeRelics(items: Record<string, RawYattaRelic>): LiveCatalogRelic[] {
  return Object.values(items)
    .filter((r) => r && r.name && r.icon)
    .map((r) => {
      const affixes = Object.values(r.affixList || {});
      return {
        id: String(r.id),
        name: r.name,
        maxRarity: Math.max(...(r.levelList || [4])),
        iconUrl: enkaAsset(r.icon),
        twoPc: (affixes[0] || '').replace(/\\n/g, ' '),
        fourPc: (affixes[1] || '').replace(/\\n/g, ' '),
        sortOrder: r.sortOrder || 0
      };
    });
}

export async function GET() {
  const localAvatars = normalizeAvatars(
    (yattaAvatarsLocal as unknown as { data: { items: Record<string, RawYattaAvatar> } }).data
      .items
  );
  const localWeapons = normalizeWeapons(
    (yattaWeaponsLocal as unknown as { data: { items: Record<string, RawYattaWeapon> } }).data
      .items
  );
  const localRelics = normalizeRelics(
    (yattaRelicsLocal as unknown as { data: { items: Record<string, RawYattaRelic> } }).data
      .items
  );

  try {
    const [avRes, wepRes, relRes, calRes] = await Promise.all([
      fetch('https://gi.yatta.moe/api/v2/pt/avatar', {
        next: { revalidate: 21600 },
        headers: { 'User-Agent': 'TeyvatNexus/3.0' }
      }).catch(() => null),
      fetch('https://gi.yatta.moe/api/v2/pt/weapon', {
        next: { revalidate: 21600 },
        headers: { 'User-Agent': 'TeyvatNexus/3.0' }
      }).catch(() => null),
      fetch('https://gi.yatta.moe/api/v2/pt/reliquary', {
        next: { revalidate: 21600 },
        headers: { 'User-Agent': 'TeyvatNexus/3.0' }
      }).catch(() => null),
      fetch('https://api.ennead.cc/mihoyo/genshin/calendar', {
        next: { revalidate: 3600 },
        headers: { 'User-Agent': 'TeyvatNexus/3.0' }
      }).catch(() => null)
    ]);

    const liveAvatars =
      avRes && avRes.ok
        ? normalizeAvatars(
            ((await avRes.json()) as { data?: { items?: Record<string, RawYattaAvatar> } }).data
              ?.items || {}
          )
        : [];

    const liveWeapons =
      wepRes && wepRes.ok
        ? normalizeWeapons(
            ((await wepRes.json()) as { data?: { items?: Record<string, RawYattaWeapon> } }).data
              ?.items || {}
          )
        : [];

    const liveRelics =
      relRes && relRes.ok
        ? normalizeRelics(
            ((await relRes.json()) as { data?: { items?: Record<string, RawYattaRelic> } }).data
              ?.items || {}
          )
        : [];

    // Mescla ao vivo + local (sempre priorizando os dados mais recentes da API oficial!)
    const recentCutoff = Math.floor(Date.now() / 1000) - 42 * 86400; // 1 ciclo oficial de atualização (42 dias)

    const avMap = new Map<string, LiveCatalogAvatar>();
    for (const a of localAvatars) {
      avMap.set(a.id, { ...a, isNew: Boolean(a.release && a.release >= recentCutoff) });
    }
    for (const a of liveAvatars) {
      avMap.set(a.id, { ...a, isNew: Boolean(a.release && a.release >= recentCutoff) });
    }

    const wepMap = new Map<string, LiveCatalogWeapon>();
    for (const w of localWeapons) wepMap.set(w.id, w);
    for (const w of liveWeapons) wepMap.set(w.id, w);

    const localRelicIds = new Set(localRelics.map((r) => r.id));
    const relicMap = new Map<string, LiveCatalogRelic>();
    for (const r of localRelics) relicMap.set(r.id, { ...r, isNew: false });
    for (const r of liveRelics) {
      relicMap.set(r.id, {
        ...r,
        isNew: !localRelicIds.has(r.id)
      });
    }

    // Injeta personagens e armas dos BANNERS ATUAIS (sem marcar personagens antigos como NOVO!)
    const localAvIds = new Set(localAvatars.map((a) => a.id));
    const localWepIds = new Set(localWeapons.map((w) => w.id));

    if (calRes && calRes.ok) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cal = (await calRes.json()) as { banners?: any[] };
      const nowEpoch = Math.floor(Date.now() / 1000);
      for (const b of Array.isArray(cal.banners) ? cal.banners : []) {
        for (const c of Array.isArray(b.characters) ? b.characters : []) {
          const cid = String(c.id || '');
          if (!cid || !c.name) continue;
          const existing = avMap.get(cid);
          // Usa a data REAL de lançamento da Yatta.moe (últimos 42 dias = patch atual) — nunca marca antigos como NOVO!
          const realRelease = existing?.release || nowEpoch;
          const isBrandNew =
            cid !== '10000148' &&
            (!localAvIds.has(cid) || realRelease >= recentCutoff);
          avMap.set(cid, {
            id: cid,
            name: String(c.name),
            rank: Number(c.rarity || existing?.rank || 5),
            element: String(c.element || existing?.element || 'Hydro'),
            weaponType:
              existing?.weaponType ||
              (cid === '10000149'
                ? 'WEAPON_BOW'
                : cid === '10000147'
                  ? 'WEAPON_CLAYMORE'
                  : undefined),
            avatarUrl: String(c.icon || existing?.avatarUrl || ''),
            release: realRelease,
            isNew: isBrandNew
          });
        }
        for (const w of Array.isArray(b.weapons) ? b.weapons : []) {
          const wid = String(w.id || '');
          if (!wid || !w.name) continue;
          const existing = wepMap.get(wid);
          const wRank = Number(w.rarity || existing?.rank || 5);
          const seq = Number(wid) % 100;
          const isBrandNewWep =
            !localWepIds.has(wid) ||
            (wRank === 5 && seq >= 17) ||
            (wRank === 4 && seq >= 37);
          wepMap.set(wid, {
            id: wid,
            name: String(w.name),
            route: existing?.route || String(w.name),
            rank: wRank,
            weaponType: existing?.weaponType || inferWeaponTypeFromId(wid),
            iconUrl: String(w.icon || existing?.iconUrl || ''),
            isNew: isBrandNewWep
          });
        }
      }
    }

    return NextResponse.json({
      source: liveAvatars.length > 0 ? 'live' : 'local',
      avatars: Array.from(avMap.values()),
      weapons: Array.from(wepMap.values()),
      relics: Array.from(relicMap.values()).sort(
        (a, b) =>
          (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) ||
          b.maxRarity - a.maxRarity ||
          b.sortOrder - a.sortOrder
      )
    });
  } catch {
    return NextResponse.json({
      source: 'local',
      avatars: localAvatars,
      weapons: localWeapons,
      relics: localRelics.sort((a, b) => b.maxRarity - a.maxRarity || b.sortOrder - a.sortOrder)
    });
  }
}
