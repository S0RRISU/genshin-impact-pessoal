import { NextRequest, NextResponse } from 'next/server';
import { fetchHoyolabLiveProfile } from '@/lib/hoyolab-server';

interface HoyolabPayload {
  uid?: string;
  ltuid?: string;
  ltoken?: string;
  cookieToken?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as HoyolabPayload;
    const profile = await fetchHoyolabLiveProfile({
      uid: String(body.uid || '').trim(),
      ltuid: String(body.ltuid || '').trim(),
      ltoken: String(body.ltoken || '').trim(),
      cookieToken: body.cookieToken ? String(body.cookieToken).trim() : undefined
    });
    return NextResponse.json(profile);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Erro ao processar sincronização da conta.';
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
