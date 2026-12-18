import { NextResponse } from 'next/server';
import type { WishBanner, WishEntry } from '@/types/nexus';

interface HoyoGachaRow {
  id: string;
  name: string;
  rank_type: string;
  time: string;
  item_type?: string;
}

const BANNER_MAP: Array<{ gachaType: string; banner: WishBanner }> = [
  { gachaType: '301', banner: 'character' },
  { gachaType: '302', banner: 'weapon' },
  { gachaType: '200', banner: 'standard' }
];

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { url?: string };
    const rawUrl = (body.url || '').trim();
    if (!rawUrl) {
      return NextResponse.json(
        { error: 'Cole o link do histórico de desejos (getGachaLog).' },
        { status: 400 }
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return NextResponse.json(
        { error: 'Link inválido. Copie o link completo gerado pelo jogo.' },
        { status: 400 }
      );
    }

    // Segurança SSRF: aceita apenas domínios oficiais da HoYoverse / miHoYo
    const allowedHost =
      parsed.hostname.endsWith('hoyoverse.com') || parsed.hostname.endsWith('mihoyo.com');
    if (!allowedHost || !parsed.searchParams.get('authkey')) {
      return NextResponse.json(
        { error: 'Link não reconhecido como histórico oficial do Genshin Impact.' },
        { status: 400 }
      );
    }

    const result: Record<WishBanner, WishEntry[]> = {
      character: [],
      weapon: [],
      standard: []
    };

    for (const { gachaType, banner } of BANNER_MAP) {
      const collected: HoyoGachaRow[] = [];
      let endId = '0';

      // Busca até 25 páginas (500 tiros mais recentes por banner) com pausa suave para não tomar rate-limit
      for (let page = 1; page <= 25; page++) {
        const apiUrl = new URL(
          `${parsed.origin}/gacha_info/api/getGachaLog`
        );
        parsed.searchParams.forEach((val, key) => {
          apiUrl.searchParams.set(key, val);
        });
        apiUrl.searchParams.set('gacha_type', gachaType);
        apiUrl.searchParams.set('page', String(page));
        apiUrl.searchParams.set('size', '20');
        apiUrl.searchParams.set('end_id', endId);
        apiUrl.searchParams.set('lang', 'pt-pt');

        const res = await fetch(apiUrl.toString(), {
          headers: { 'User-Agent': 'TeyvatNexus/3.0' },
          cache: 'no-store'
        });
        const json = (await res.json()) as {
          retcode: number;
          message?: string;
          data?: { list?: HoyoGachaRow[] };
        };

        if (json.retcode === -101) {
          return NextResponse.json(
            { error: 'Link expirado. Abra o histórico de desejos no jogo novamente e copie um novo link.' },
            { status: 401 }
          );
        }
        if (json.retcode !== 0) {
          break;
        }

        const rows = json.data?.list || [];
        if (rows.length === 0) break;

        collected.push(...rows);
        endId = rows[rows.length - 1].id;
        if (rows.length < 20) break;
        await sleep(220);
      }

      // Calcula o pity real de cada 5★ / 4★ (do mais antigo para o mais recente)
      const reversed = [...collected].reverse();
      let pity5 = 0;
      const withPity: WishEntry[] = [];
      for (const row of reversed) {
        pity5 += 1;
        const rarity = (row.rank_type === '5' ? 5 : row.rank_type === '4' ? 4 : 3) as 3 | 4 | 5;
        const itemPity = rarity === 5 ? pity5 : 1;
        if (rarity === 5) pity5 = 0;
        withPity.push({
          id: row.id,
          name: row.name,
          rarity,
          pity: itemPity,
          date: row.time?.slice(0, 10) || new Date().toISOString().slice(0, 10)
        });
      }

      // Retorna do mais recente para o mais antigo (padrão do calculatePity)
      result[banner] = withPity.reverse();
    }

    const totalImported =
      result.character.length + result.weapon.length + result.standard.length;

    return NextResponse.json({
      wishes: result,
      totalImported
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Não foi possível importar o histórico de desejos.'
      },
      { status: 500 }
    );
  }
}
