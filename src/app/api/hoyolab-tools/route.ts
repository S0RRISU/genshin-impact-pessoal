import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  claimHoyolabDailyCheckin,
  decryptHoyolabCredentials,
  fetchHoyolabCheckinData,
  fetchHoyolabDetailedNote,
  fetchHoyolabHardChallenge,
  fetchHoyolabSpiralAbyss,
  fetchHoyolabTheater,
  fetchHoyolabTravelerDiary,
  type HoyolabCookiePayload
} from '@/lib/hoyolab-server';

function createAuthedSupabase(authHeader: string) {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    global: {
      headers: {
        Authorization: authHeader
      }
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
}

async function resolveCredentialsFromAuth(
  authHeader: string
): Promise<HoyolabCookiePayload | null> {
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const sb = createAuthedSupabase(authHeader);
  if (!sb) return null;
  const { data: userData, error: userErr } = await sb.auth.getUser();
  if (userErr || !userData?.user) return null;
  const { data: credRows } = await sb
    .from('hoyolab_credentials')
    .select('ciphertext, nonce, auth_tag')
    .eq('user_id', userData.user.id)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (!credRows || credRows.length === 0) return null;
  const row = credRows[0];
  return decryptHoyolabCredentials(row.ciphertext, row.nonce, row.auth_tag);
}

/**
 * GET /api/hoyolab-tools?tool=all|note|checkin|diary|abyss|theater&month=0&schedule=1
 * Lê as credenciais criptografadas da conta logada (Supabase) e retorna dados reais
 * das ferramentas oficiais da HoYoLAB.
 */
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    const creds = await resolveCredentialsFromAuth(authHeader);
    if (!creds) {
      return NextResponse.json(
        {
          needsAuth: true,
          error:
            'Conecte sua conta HoYoLAB (com cookies salvos na nuvem) para carregar as ferramentas em tempo real.'
        },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const tool = (searchParams.get('tool') || 'all').toLowerCase();
    const month = Number(searchParams.get('month') || '0') || 0;
    const scheduleRaw = Number(searchParams.get('schedule') || '1');
    const scheduleType: 1 | 2 = scheduleRaw === 2 ? 2 : 1;

    const safe = async <T,>(fn: () => Promise<T>): Promise<{ data: T | null; error?: string }> => {
      try {
        return { data: await fn() };
      } catch (err) {
        return { data: null, error: err instanceof Error ? err.message : 'Erro ao consultar HoYoLAB.' };
      }
    };

    if (tool === 'note') {
      const r = await safe(() => fetchHoyolabDetailedNote(creds));
      return NextResponse.json({ note: r.data, error: r.error });
    }
    if (tool === 'checkin') {
      const r = await safe(() => fetchHoyolabCheckinData(creds));
      return NextResponse.json({ checkin: r.data, error: r.error });
    }
    if (tool === 'diary') {
      const r = await safe(() => fetchHoyolabTravelerDiary(creds, month));
      return NextResponse.json({ diary: r.data, error: r.error });
    }
    if (tool === 'abyss') {
      const r = await safe(() => fetchHoyolabSpiralAbyss(creds, scheduleType));
      return NextResponse.json({ abyss: r.data, error: r.error });
    }
    if (tool === 'theater') {
      const r = await safe(() => fetchHoyolabTheater(creds));
      return NextResponse.json({ theater: r.data, error: r.error });
    }
    if (tool === 'stygian') {
      const r = await safe(() => fetchHoyolabHardChallenge(creds));
      return NextResponse.json({ stygian: r.data, error: r.error });
    }

    // all: busca todas as ferramentas em paralelo
    const [note, checkin, diary, abyss, theater, stygian] = await Promise.all([
      safe(() => fetchHoyolabDetailedNote(creds)),
      safe(() => fetchHoyolabCheckinData(creds)),
      safe(() => fetchHoyolabTravelerDiary(creds, month)),
      safe(() => fetchHoyolabSpiralAbyss(creds, scheduleType)),
      safe(() => fetchHoyolabTheater(creds)),
      safe(() => fetchHoyolabHardChallenge(creds))
    ]);

    return NextResponse.json({
      uid: creds.uid,
      note: note.data,
      checkin: checkin.data,
      diary: diary.data,
      abyss: abyss.data,
      theater: theater.data,
      stygian: stygian.data,
      errors: {
        note: note.error,
        checkin: checkin.error,
        diary: diary.error,
        abyss: abyss.error,
        theater: theater.error,
        stygian: stygian.error
      }
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro interno nas ferramentas HoYoLAB.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/hoyolab-tools
 * { action: 'checkin' } -> resgata o Check-in Diário real na HoYoLAB!
 */
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    const creds = await resolveCredentialsFromAuth(authHeader);
    if (!creds) {
      return NextResponse.json(
        { error: 'Conecte sua conta HoYoLAB com cookies salvos para resgatar o check-in.' },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as { action?: string };
    if (body.action === 'checkin') {
      const result = await claimHoyolabDailyCheckin(creds);
      const updated = await fetchHoyolabCheckinData(creds).catch(() => null);
      return NextResponse.json({ ...result, checkin: updated });
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao executar ação na HoYoLAB.' },
      { status: 400 }
    );
  }
}
