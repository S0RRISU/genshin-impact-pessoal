import { NextRequest, NextResponse } from 'next/server';

export interface LoreItem {
  name: string;
  desc: string;
}

export interface CharLoreResponse {
  constellations: LoreItem[];
  talents: LoreItem[];
}

const loreCache = new Map<string, CharLoreResponse>();

function cleanDesc(raw: unknown): string {
  return String(raw || '')
    .replace(/<color=[^>]+>/gi, '')
    .replace(/<\/color>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\\n/g, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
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
    headers: { 'User-Agent': 'TeyvatNexus/1.0' },
    next: { revalidate: 86400 }
  });
  if (!res.ok) return null;
  const json = await res.json();
  if (!json || json.error || (!json.c1 && !json.combat1)) return null;
  return json;
}

export async function GET(request: NextRequest) {
  const name = (request.nextUrl.searchParams.get('name') || '').trim();
  if (!name) {
    return NextResponse.json({ constellations: [], talents: [] }, { status: 400 });
  }

  const key = name.toLowerCase();
  if (loreCache.has(key)) {
    return NextResponse.json(loreCache.get(key), {
      headers: { 'Cache-Control': 'public, max-age=86400' }
    });
  }

  try {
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
      headers: { 'Cache-Control': 'public, max-age=86400' }
    });
  } catch {
    return NextResponse.json({ constellations: [], talents: [] });
  }
}
