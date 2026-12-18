import { NextResponse } from 'next/server';

export interface RedeemCodeItem {
  code: string;
  rewards: string;
  region?: string;
}

const FALLBACK_CODES: RedeemCodeItem[] = [
  {
    code: 'GENSHINGIFT',
    rewards: '50 Gemas Essenciais · 3× Experiência do Herói (Permanente)',
    region: 'Global'
  }
];

let cachedResult: { codes: RedeemCodeItem[]; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 1000 * 60 * 15; // 15 minutos

function formatRewards(raw: string): string {
  if (!raw || !raw.trim()) return 'Gemas Essenciais & Materiais';
  return raw
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 4)
    .map((part) =>
      part
        .replace(/Primogem\*(\d+)/i, '$1 Gemas')
        .replace(/Mora\*(\d+)/i, '$1 Mora')
        .replace(/Hero's Wit\*(\d+)/i, '$1× EXP do Herói')
        .replace(/Adventurer's Experience\*(\d+)/i, '$1× EXP de Aventureiro')
        .replace(/Mystic Enhancement Ore\*(\d+)/i, '$1× Minério Místico')
        .replace(/\*(\d+)/g, ' ×$1')
    )
    .join(' · ');
}

async function fetchSeriaCodes(): Promise<RedeemCodeItem[]> {
  const res = await fetch('https://hoyo-codes.seria.moe/codes?game=genshin', {
    headers: { 'User-Agent': 'TeyvatNexus/3.0' },
    next: { revalidate: 900 }
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    codes?: Array<{ code?: string; status?: string; rewards?: string }>;
  };
  const list = Array.isArray(json.codes) ? json.codes : [];
  return list
    .filter((c) => c.code && (!c.status || c.status.toUpperCase() === 'OK'))
    .map((c) => ({
      code: String(c.code).trim().toUpperCase(),
      rewards: formatRewards(String(c.rewards || '')),
      region: 'Global'
    }));
}

async function fetchEnneadCodes(): Promise<RedeemCodeItem[]> {
  const res = await fetch('https://api.ennead.cc/mihoyo/genshin/codes', {
    headers: { 'User-Agent': 'TeyvatNexus/3.0' },
    next: { revalidate: 900 }
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    active?: Array<{ code?: string; rewards?: string[] }>;
  };
  const active = Array.isArray(json.active) ? json.active : [];
  return active
    .filter((c) => c.code)
    .map((c) => ({
      code: String(c.code).trim().toUpperCase(),
      rewards: formatRewards(Array.isArray(c.rewards) ? c.rewards.join('; ') : ''),
      region: 'Global'
    }));
}

export async function GET() {
  if (cachedResult && Date.now() - cachedResult.fetchedAt < CACHE_TTL_MS) {
    return NextResponse.json(cachedResult);
  }
  try {
    const [seria, ennead] = await Promise.all([
      fetchSeriaCodes().catch(() => []),
      fetchEnneadCodes().catch(() => [])
    ]);

    const seen = new Set<string>();
    const merged: RedeemCodeItem[] = [];
    for (const item of [...seria, ...ennead]) {
      if (!item.code || seen.has(item.code)) continue;
      seen.add(item.code);
      merged.push(item);
    }

    const codes = merged.length > 0 ? merged.slice(0, 12) : FALLBACK_CODES;
    cachedResult = { codes, fetchedAt: Date.now() };
    return NextResponse.json(cachedResult, {
      headers: { 'Cache-Control': 'public, max-age=900' }
    });
  } catch {
    return NextResponse.json({ codes: FALLBACK_CODES, fetchedAt: Date.now() });
  }
}
