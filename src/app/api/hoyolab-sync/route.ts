import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  decryptHoyolabCredentials,
  encryptHoyolabCredentials,
  fetchHoyolabLiveProfile,
  getServerRegion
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

/**
 * POST /api/hoyolab-sync
 * - Com { uid, ltuid, ltoken, cookieToken, save: true }: autentica na HoYoLAB,
 *   criptografa com AES-256-GCM e salva em public.hoyolab_credentials vinculado ao usuário logado.
 * - Com { action: 'auto' }: lê os cookies criptografados do usuário logado no Supabase,
 *   descriptografa em memória no servidor e retorna os dados atualizados em tempo real da HoYoLAB.
 */
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      return NextResponse.json(
        { error: 'Faça login na sua conta na nuvem (aba Conta) para salvar/sincronizar automaticamente.' },
        { status: 401 }
      );
    }

    const sb = createAuthedSupabase(authHeader);
    if (!sb) {
      return NextResponse.json({ error: 'Supabase não configurado.' }, { status: 500 });
    }

    const { data: userData, error: userErr } = await sb.auth.getUser();
    if (userErr || !userData?.user) {
      return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 });
    }
    const userId = userData.user.id;

    const body = (await request.json()) as {
      action?: 'auto' | 'save';
      uid?: string;
      ltuid?: string;
      ltoken?: string;
      cookieToken?: string;
    };

    // MODO 1: Sincronização automática usando cookies criptografados já salvos na conta
    if (body.action === 'auto') {
      const { data: credRows, error: credErr } = await sb
        .from('hoyolab_credentials')
        .select('game_account_id, ciphertext, nonce, auth_tag, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(1);

      if (credErr || !credRows || credRows.length === 0) {
        return NextResponse.json({ hasSavedCredentials: false, profile: null });
      }

      const row = credRows[0];
      const creds = decryptHoyolabCredentials(row.ciphertext, row.nonce, row.auth_tag);
      const profile = await fetchHoyolabLiveProfile(creds);

      return NextResponse.json({
        hasSavedCredentials: true,
        autoSynced: true,
        profile
      });
    }

    // MODO 2: Validar cookies novos na HoYoLAB, criptografar (AES-256-GCM) e salvar na conta
    const uid = String(body.uid || '').trim();
    const ltuid = String(body.ltuid || '').trim();
    const ltoken = String(body.ltoken || '').trim();
    const cookieToken = body.cookieToken ? String(body.cookieToken).trim() : undefined;

    const profile = await fetchHoyolabLiveProfile({ uid, ltuid, ltoken, cookieToken });

    // Garante que existe uma game_account para esse UID do usuário
    const { data: existingAccs } = await sb
      .from('game_accounts')
      .select('id, genshin_uid')
      .eq('user_id', userId)
      .eq('genshin_uid', uid)
      .limit(1);

    let gameAccountId = existingAccs?.[0]?.id as string | undefined;

    if (!gameAccountId) {
      const { data: insertedAcc, error: accErr } = await sb
        .from('game_accounts')
        .insert({
          user_id: userId,
          genshin_uid: uid,
          server_region: getServerRegion(uid),
          nickname: profile.nickname,
          adventure_rank: profile.level,
          is_primary: true
        })
        .select('id')
        .single();

      if (accErr || !insertedAcc) {
        return NextResponse.json({
          profile,
          saved: false,
          warning: 'Sincronizado com sucesso, mas não foi possível vincular à tabela game_accounts.'
        });
      }
      gameAccountId = insertedAcc.id;
    }

    const encrypted = encryptHoyolabCredentials({ uid, ltuid, ltoken, cookieToken });

    const { error: upsertErr } = await sb.from('hoyolab_credentials').upsert(
      {
        game_account_id: gameAccountId,
        user_id: userId,
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        auth_tag: encrypted.authTag,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'game_account_id' }
    );

    if (upsertErr) {
      return NextResponse.json({
        profile,
        saved: false,
        warning: `Sincronizado, mas houve erro ao salvar criptografado: ${upsertErr.message}`
      });
    }

    return NextResponse.json({
      profile,
      saved: true
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Erro na sincronização criptografada da conta.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }
    const sb = createAuthedSupabase(authHeader);
    if (!sb) return NextResponse.json({ error: 'Supabase não configurado.' }, { status: 500 });

    const { data: userData } = await sb.auth.getUser();
    if (!userData?.user) {
      return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 });
    }

    await sb.from('hoyolab_credentials').delete().eq('user_id', userData.user.id);
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: 'Erro ao remover credenciais.' }, { status: 500 });
  }
}
