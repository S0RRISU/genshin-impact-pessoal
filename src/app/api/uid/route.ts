import { NextRequest, NextResponse } from 'next/server';
import { parseEnkaPayload } from '@/lib/enka-parser';

export async function GET(request: NextRequest) {
  const uid = (request.nextUrl.searchParams.get('uid') || '').trim();

  if (!/^\d{9,10}$/.test(uid)) {
    return NextResponse.json(
      { error: 'Informe um UID válido com 9 ou 10 dígitos.' },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(`https://enka.network/api/uid/${uid}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TeyvatNexus/1.0'
      },
      cache: 'no-store'
    });

    if (res.status === 404) {
      return NextResponse.json(
        { error: 'UID não encontrado nos servidores públicos.' },
        { status: 404 }
      );
    }

    if (res.status === 424) {
      return NextResponse.json(
        { error: 'Servidores do jogo em manutenção no momento.' },
        { status: 424 }
      );
    }

    if (res.status === 429) {
      return NextResponse.json(
        { error: 'Limite de consultas atingido. Tente novamente em instantes.' },
        { status: 429 }
      );
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: `Erro ao consultar UID (status ${res.status}).` },
        { status: res.status }
      );
    }

    const raw = await res.json();
    const parsed = parseEnkaPayload(raw, uid, 'uid');
    return NextResponse.json(parsed);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Falha de rede ao consultar UID.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
