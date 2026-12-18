import { NextRequest, NextResponse } from 'next/server';
import { enkaAsset } from '@/lib/assets';

export interface LoreItem {
  name: string;
  desc: string;
  icon?: string;
}

export interface CharLoreResponse {
  title?: string;
  description?: string;
  weaponType?: string;
  splashUrl?: string;
  constellations: LoreItem[];
  talents: LoreItem[];
  passives?: LoreItem[];
}

const loreCache = new Map<string, CharLoreResponse>();

function cleanDesc(raw: unknown): string {
  return String(raw || '')
    .replace(/<color=[^>]+>/gi, '')
    .replace(/<\/color>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\\n/g, ' ')
    .replace(/\{LAYOUT_[^}]+\}/g, '')
    .replace(/#|\{[^}]+\}/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const WEAPON_TYPE_PT: Record<string, string> = {
  WEAPON_SWORD_ONE_HAND: 'Espada',
  WEAPON_CLAYMORE: 'Espadão',
  WEAPON_POLE: 'Lança',
  WEAPON_BOW: 'Arco',
  WEAPON_CATALYST: 'Catalisador'
};

async function fetchYattaChar(id: string): Promise<CharLoreResponse | null> {
  if (!id || !/^\d+$/.test(id)) return null;
  for (const lang of ['pt', 'en'] as const) {
    try {
      const res = await fetch(`https://gi.yatta.moe/api/v2/${lang}/avatar/${id}`, {
        headers: { 'User-Agent': 'TeyvatNexus/3.0' },
        next: { revalidate: 21600 }
      });
      if (!res.ok) continue;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const json = (await res.json()) as { data?: any };
      const d = json?.data;
      if (!d) continue;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rawTalents: any[] = d.talent ? Object.values(d.talent) : [];
      const combatTalents = rawTalents
        .filter((t) => t && (t.type === 0 || t.type === 1) && t.name)
        .slice(0, 3)
        .map((t) => ({
          name: cleanDesc(t.name),
          desc: cleanDesc(t.description),
          icon: t.icon ? enkaAsset(t.icon) : undefined
        }));

      const passives = rawTalents
        .filter((t) => t && t.type === 2 && t.name)
        .slice(0, 4)
        .map((t) => ({
          name: cleanDesc(t.name),
          desc: cleanDesc(t.description),
          icon: t.icon ? enkaAsset(t.icon) : undefined
        }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rawConsts: any[] = d.constellation ? Object.values(d.constellation) : [];
      const constellations = rawConsts
        .filter((c) => c && c.name)
        .slice(0, 6)
        .map((c) => ({
          name: cleanDesc(c.name),
          desc: cleanDesc(c.description),
          icon: c.icon ? enkaAsset(c.icon) : undefined
        }));

      const iconName = String(d.icon || '');
      const gachaIcon = iconName.replace('UI_AvatarIcon_', 'UI_Gacha_AvatarImg_');
      const splashUrl = gachaIcon
        ? `https://gi.yatta.moe/assets/UI/${gachaIcon}.png`
        : undefined;

      if (combatTalents.length > 0 || constellations.length > 0) {
        return {
          title: cleanDesc(d.fetter?.title),
          description: cleanDesc(d.fetter?.detail),
          weaponType: WEAPON_TYPE_PT[String(d.weaponType || '')] || undefined,
          splashUrl,
          talents: combatTalents,
          passives,
          constellations
        };
      }
    } catch {
      // tenta próximo idioma
    }
  }
  return null;
}

async function fetchGenshinDb(
  endpoint: 'constellations' | 'talents',
  charName: string,
  lang: 'Portuguese' | 'English'
) {
  const normalized = charName
    .replace(/^Shogun Raiden$/i, 'Raiden Shogun')
    .replace(/^Viajante$/i, 'Traveler');
  const url = `https://genshin-db-api.vercel.app/api/v5/${endpoint}?query=${encodeURIComponent(
    normalized
  )}&resultLanguage=${lang}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'TeyvatNexus/3.0' },
    next: { revalidate: 86400 }
  });
  if (!res.ok) return null;
  const json = await res.json();
  if (!json || json.error || (!json.c1 && !json.combat1)) return null;
  return json;
}

export async function GET(request: NextRequest) {
  const id = (request.nextUrl.searchParams.get('id') || '').trim();
  const name = (request.nextUrl.searchParams.get('name') || '').trim();
  if (!name && !id) {
    return NextResponse.json({ constellations: [], talents: [] }, { status: 400 });
  }

  const key = `${id}:${name.toLowerCase()}`;
  if (loreCache.has(key)) {
    return NextResponse.json(loreCache.get(key), {
      headers: { 'Cache-Control': 'public, max-age=21600' }
    });
  }

  try {
    // 1. Prioriza Yatta.moe PT (possui lançamentos Day-1 como Anastasya, Danica, Alyosha em português!)
    if (id) {
      const yatta = await fetchYattaChar(id);
      if (yatta) {
        loreCache.set(key, yatta);
        return NextResponse.json(yatta, {
          headers: { 'Cache-Control': 'public, max-age=21600' }
        });
      }
    }

    // 2. Fallback: genshin-db-api
    if (name) {
      let [constsData, talentsData] = await Promise.all([
        fetchGenshinDb('constellations', name, 'Portuguese'),
        fetchGenshinDb('talents', name, 'Portuguese')
      ]);

      if (!constsData) {
        constsData = await fetchGenshinDb('constellations', name, 'English');
      }
      if (!talentsData) {
        talentsData = await fetchGenshinDb('talents', name, 'English');
      }

      const constellations: LoreItem[] = constsData
        ? ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map((k, idx) => ({
            name: cleanDesc(constsData[k]?.name) || `Constelação C${idx + 1}`,
            desc: cleanDesc(constsData[k]?.descriptionRaw || constsData[k]?.description)
          }))
        : [];

      const talents: LoreItem[] = talentsData
        ? ['combat1', 'combat2', 'combat3'].map((k, idx) => ({
            name:
              cleanDesc(talentsData[k]?.name) ||
              ['Ataque Normal', 'Habilidade Elemental', 'Supremo'][idx],
            desc: cleanDesc(talentsData[k]?.descriptionRaw || talentsData[k]?.description)
          }))
        : [];

      const payload: CharLoreResponse = { constellations, talents };
      if (constellations.length > 0 || talents.length > 0) {
        loreCache.set(key, payload);
      }

      return NextResponse.json(payload, {
        headers: { 'Cache-Control': 'public, max-age=21600' }
      });
    }

    return NextResponse.json({ constellations: [], talents: [] });
  } catch {
    return NextResponse.json({ constellations: [], talents: [] });
  }
}
