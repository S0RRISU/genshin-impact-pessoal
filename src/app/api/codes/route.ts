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
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutos

function stripWikiMarkup(raw: string): string {
  return raw
    .replace(/\{\{Item\|([^|}]+)(?:\|([^}|]+))?[^}]*\}\}/gi, (_, name, qty) =>
      qty ? `${qty}× ${name}` : name
    )
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/'''?/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchLiveWikiCodes(): Promise<RedeemCodeItem[]> {
  const endpoint =
    'https://genshin-impact.fandom.com/api.php?action=parse&page=Promotional_Code&prop=wikitext&format=json';
  const res = await fetch(endpoint, {
    headers: { 'User-Agent': 'TeyvatNexus/1.0' },
    next: { revalidate: 1800 }
  });
  if (!res.ok) return FALLBACK_CODES;
  const json = await res.json();
  const wikitext: string = json?.parse?.wikitext?.['*'] || '';
  if (!wikitext) return FALLBACK_CODES;

  const rows = wikitext.split(/\n\|-\s*\n/);
  const active: RedeemCodeItem[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    // Pula cabeçalhos de wiki e linhas expiradas
    if (/CustomTabs|wikitable|! Code/i.test(row)) continue;
    if (/background-color:\s*#99|expired|expirado/i.test(row)) continue;

    // Só aceita linhas com link real de resgate da HoYoverse ou marcador explícito de código válido
    const codeMatch = row.match(/gift\?code=([A-Z0-9]{6,20})/i);
    if (!codeMatch) continue;

    const isMarkedValid =
      /background-color:\s*#(?:99ff99|ccffcc|b6d7a8|9f9|cfc)/i.test(row) ||
      /Valid:/i.test(row) ||
      /Indefinite/i.test(row) ||
      codeMatch[1].toUpperCase() === 'GENSHINGIFT';
    if (!isMarkedValid) continue;

    const code = codeMatch[1].toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);

    const rewardMatches = Array.from(
      row.matchAll(/\{\{Item\|([^|}]+)(?:\|([^}|]+))?[^}]*\}\}/gi)
    ).map((m) => (m[2] ? `${m[2]}× ${m[1]}` : m[1]));

    const rewards =
      rewardMatches.length > 0
        ? rewardMatches.slice(0, 3).join(' · ')
        : 'Gemas Essenciais & Materiais';

    active.push({
      code,
      rewards,
      region: 'Global'
    });

    if (active.length >= 8) break;
  }

  return active.length > 0 ? active : FALLBACK_CODES;
}

export async function GET() {
  if (cachedResult && Date.now() - cachedResult.fetchedAt < CACHE_TTL_MS) {
    return NextResponse.json(cachedResult);
  }
  try {
    const codes = await fetchLiveWikiCodes();
    cachedResult = { codes, fetchedAt: Date.now() };
    return NextResponse.json(cachedResult, {
      headers: { 'Cache-Control': 'public, max-age=1800' }
    });
  } catch {
    return NextResponse.json({ codes: FALLBACK_CODES, fetchedAt: Date.now() });
  }
}
