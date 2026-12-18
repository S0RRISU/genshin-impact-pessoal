import { NextRequest, NextResponse } from 'next/server';

export interface CharRealMaterial {
  id: string;
  name: string;
  iconUrl: string;
  category: 'chefe' | 'livro' | 'semanal' | 'gema' | 'local';
  need: number;
  domainDays?: string;
}

export interface CharMaterialsResponse {
  charId: string;
  materials: CharRealMaterial[];
  domainDays?: string;
}

const matCache = new Map<string, CharMaterialsResponse>();
let materialIndexCache: Record<string, { name?: string; icon?: string; type?: string }> | null =
  null;

const WEEKDAY_PT: Record<string, string> = {
  monday: 'Seg / Qui / Dom',
  tuesday: 'Ter / Sex / Dom',
  wednesday: 'Qua / Sáb / Dom',
  thursday: 'Seg / Qui / Dom',
  friday: 'Ter / Sex / Dom',
  saturday: 'Qua / Sáb / Dom'
};

async function getMaterialIndex() {
  if (materialIndexCache) return materialIndexCache;
  try {
    const res = await fetch('https://gi.yatta.moe/api/v2/pt/material', {
      headers: { 'User-Agent': 'TeyvatNexus/3.0' },
      next: { revalidate: 86400 }
    });
    if (res.ok) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const json = (await res.json()) as { data?: { items?: Record<string, any> } };
      if (json.data?.items) {
        materialIndexCache = json.data.items;
        return materialIndexCache;
      }
    }
  } catch {
    // fallback silencioso
  }
  return {};
}

export async function GET(request: NextRequest) {
  const id = (request.nextUrl.searchParams.get('id') || '').trim();
  if (!id || !/^\d+$/.test(id)) {
    return NextResponse.json({ charId: id, materials: [] });
  }

  if (matCache.has(id)) {
    return NextResponse.json(matCache.get(id), {
      headers: { 'Cache-Control': 'public, max-age=21600' }
    });
  }

  try {
    const [charRes, matIndex] = await Promise.all([
      fetch(`https://gi.yatta.moe/api/v2/pt/avatar/${id}`, {
        headers: { 'User-Agent': 'TeyvatNexus/3.0' },
        next: { revalidate: 21600 }
      }),
      getMaterialIndex()
    ]);

    if (!charRes.ok) {
      return NextResponse.json({ charId: id, materials: [] });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const json = (await charRes.json()) as { data?: any };
    const d = json.data;
    if (!d) {
      return NextResponse.json({ charId: id, materials: [] });
    }

    const materials: CharRealMaterial[] = [];
    const seen = new Set<string>();
    const addMat = (
      matId: string,
      category: CharRealMaterial['category'],
      need: number,
      domainDays?: string
    ) => {
      if (!matId || seen.has(matId)) return;
      const meta = matIndex[matId];
      if (!meta?.name) return;
      seen.add(matId);
      materials.push({
        id: matId,
        name: meta.name,
        iconUrl: meta.icon ? `https://gi.yatta.moe/assets/UI/${meta.icon}.png` : '',
        category,
        need,
        domainDays
      });
    };

    // Extrai materiais reais de ascensão (último nível de promote tem chefe + especialidade local + gema)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const promotes: any[] = Array.isArray(d.upgrade?.promote) ? d.upgrade.promote : [];
    const lastPromote = promotes[promotes.length - 1];
    const costItems: Record<string, number> = lastPromote?.costItems || {};
    for (const matId of Object.keys(costItems)) {
      const n = Number(matId);
      if (n >= 104100 && n <= 104200) {
        addMat(matId, 'gema', 6);
      } else if (n >= 113000 && n < 114000) {
        addMat(matId, 'chefe', 46);
      } else if (n >= 100000 && n < 104000) {
        addMat(matId, 'local', 168);
      }
    }

    // Extrai livros de talento + drop semanal (nível 9/10 do 1º talento de combate)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const talents: any[] = d.talent ? Object.values(d.talent) : [];
    const firstCombat = talents.find((t) => t && (t.type === 0 || t.type === 1) && t.promote);
    const t9 = firstCombat?.promote?.['9']?.costItems || firstCombat?.promote?.['8']?.costItems || {};
    let bookDays: string | undefined;

    for (const matId of Object.keys(t9)) {
      const n = Number(matId);
      if (n >= 104300 && n < 104400) {
        // Verifica dia do domínio pelo resto do ID de livros de talento
        const idx = (n - 104301) % 9;
        bookDays = idx < 3 ? WEEKDAY_PT.monday : idx < 6 ? WEEKDAY_PT.tuesday : WEEKDAY_PT.wednesday;
        addMat(matId, 'livro', 114, bookDays);
      } else if (n >= 113000 && n < 114000) {
        addMat(matId, 'semanal', 18);
      }
    }

    const payload: CharMaterialsResponse = {
      charId: id,
      materials,
      domainDays: bookDays
    };
    if (materials.length > 0) {
      matCache.set(id, payload);
    }

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'public, max-age=21600' }
    });
  } catch {
    return NextResponse.json({ charId: id, materials: [] });
  }
}
