create table if not exists public.hoyolab_credentials (
  game_account_id uuid primary key references public.game_accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  ciphertext text not null,
  nonce text not null,
  auth_tag text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.account_source_snapshots (
  game_account_id uuid not null references public.game_accounts(id) on delete cascade,
  source text not null check (source in ('enka', 'akasha')),
  payload_jsonb jsonb not null,
  fetched_at timestamptz not null,
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (game_account_id, source)
);

alter table public.hoyolab_credentials enable row level security;
alter table public.account_source_snapshots enable row level security;
revoke all on table public.hoyolab_credentials from public, anon, authenticated;
grant select, insert, update, delete on table public.hoyolab_credentials to service_role;
grant select, insert, update, delete on table public.account_source_snapshots to service_role;
grant select, insert, update, delete on table public.account_source_snapshots to authenticated;

create policy account_source_snapshots_owner_all on public.account_source_snapshots for all
  using (exists (
    select 1 from public.game_accounts as ga
    where ga.id = account_source_snapshots.game_account_id and ga.user_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.game_accounts as ga
    where ga.id = account_source_snapshots.game_account_id and ga.user_id = (select auth.uid())
  ));

create or replace function public.save_hoyolab_credentials(
  p_game_account_id uuid,
  p_ciphertext text,
  p_nonce text,
  p_auth_tag text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then return false; end if;
  if p_ciphertext is null or pg_catalog.length(p_ciphertext) > 16384
    or p_nonce is null or pg_catalog.length(p_nonce) > 64
    or p_auth_tag is null or pg_catalog.length(p_auth_tag) > 64 then
    raise exception 'invalid_credential_payload';
  end if;
  if not exists (
    select 1 from public.game_accounts as ga
    where ga.id = p_game_account_id and ga.user_id = v_user_id
  ) then
    return false;
  end if;

  insert into public.hoyolab_credentials
    (game_account_id, user_id, ciphertext, nonce, auth_tag, updated_at)
  values
    (p_game_account_id, v_user_id, p_ciphertext, p_nonce, p_auth_tag, pg_catalog.now())
  on conflict (game_account_id) do update
    set user_id = excluded.user_id,
        ciphertext = excluded.ciphertext,
        nonce = excluded.nonce,
        auth_tag = excluded.auth_tag,
        updated_at = pg_catalog.now()
    where public.hoyolab_credentials.user_id = v_user_id;

  return found;
end;
$$;

create or replace function public.delete_hoyolab_credentials(p_game_account_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then return false; end if;
  delete from public.hoyolab_credentials
  where game_account_id = p_game_account_id and user_id = v_user_id;
  return found;
end;
$$;

create or replace function public.has_hoyolab_credentials(p_game_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.hoyolab_credentials as hc
    join public.game_accounts as ga on ga.id = hc.game_account_id
    where hc.game_account_id = p_game_account_id
      and ga.user_id = (select auth.uid())
  );
$$;

revoke all on function public.save_hoyolab_credentials(uuid, text, text, text) from public, anon;
revoke all on function public.delete_hoyolab_credentials(uuid) from public, anon;
revoke all on function public.has_hoyolab_credentials(uuid) from public, anon;
grant execute on function public.save_hoyolab_credentials(uuid, text, text, text) to authenticated;
grant execute on function public.delete_hoyolab_credentials(uuid) to authenticated;
grant execute on function public.has_hoyolab_credentials(uuid) to authenticated;

create or replace function public.set_primary_game_account(p_game_account_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not exists (
    select 1 from public.game_accounts as ga
    where ga.id = p_game_account_id and ga.user_id = v_user_id
  ) then
    return false;
  end if;

  update public.game_accounts
  set is_primary = (id = p_game_account_id), updated_at = pg_catalog.now()
  where user_id = v_user_id and is_primary is distinct from (id = p_game_account_id);
  return true;
end;
$$;

revoke all on function public.set_primary_game_account(uuid) from public, anon;
grant execute on function public.set_primary_game_account(uuid) to authenticated;

create or replace function public.acquire_scheduled_sync_lock(
  p_user_id uuid,
  p_game_account_id uuid,
  p_source text,
  p_lease_seconds integer default 55
)
returns table (acquired boolean, lock_token uuid, reason text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid := pg_catalog.gen_random_uuid();
  v_acquired_token uuid;
  v_reason text;
begin
  if p_source <> 'hoyolab' or p_lease_seconds is null or p_lease_seconds < 1 or p_lease_seconds > 55 then
    raise exception 'invalid_scheduled_sync_lock';
  end if;
  if not exists (
    select 1 from public.game_accounts as ga
    where ga.id = p_game_account_id and ga.user_id = p_user_id
  ) then
    return query select false, null::uuid, 'account_not_owned'::text;
    return;
  end if;

  insert into public.sync_locks as current_lock
    (user_id, game_account_id, source, status, lock_token, lease_expires_at, cooldown_until, updated_at)
  values (
    p_user_id, p_game_account_id, p_source, 'in_progress', v_token,
    pg_catalog.now() + pg_catalog.make_interval(secs => p_lease_seconds), null, pg_catalog.now()
  )
  on conflict (user_id, game_account_id, source) do update
    set status = 'in_progress', lock_token = excluded.lock_token,
        lease_expires_at = excluded.lease_expires_at, cooldown_until = null, updated_at = pg_catalog.now()
    where (current_lock.status <> 'in_progress' or current_lock.lease_expires_at is null
      or current_lock.lease_expires_at <= pg_catalog.now())
      and (current_lock.cooldown_until is null or current_lock.cooldown_until <= pg_catalog.now())
  returning current_lock.lock_token into v_acquired_token;

  if v_acquired_token is not null then
    return query select true, v_acquired_token, 'acquired'::text;
    return;
  end if;

  select case when lock_row.cooldown_until > pg_catalog.now() then 'cooldown' else 'already_running' end
    into v_reason
  from public.sync_locks as lock_row
  where lock_row.user_id = p_user_id and lock_row.game_account_id = p_game_account_id
    and lock_row.source = p_source;
  return query select false, null::uuid, coalesce(v_reason, 'already_running');
end;
$$;

create or replace function public.release_scheduled_sync_lock(
  p_user_id uuid,
  p_game_account_id uuid,
  p_source text,
  p_lock_token uuid,
  p_new_status text,
  p_cooldown_seconds integer default 0
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_source <> 'hoyolab'
    or p_new_status not in ('succeeded', 'partial', 'failed_auth', 'failed_upstream', 'failed_timeout')
    or p_cooldown_seconds is null or p_cooldown_seconds < 0 or p_cooldown_seconds > 604800 then
    raise exception 'invalid_scheduled_sync_lock';
  end if;
  update public.sync_locks
  set status = p_new_status, lock_token = null, lease_expires_at = null,
      cooldown_until = case when p_cooldown_seconds > 0
        then pg_catalog.now() + pg_catalog.make_interval(secs => p_cooldown_seconds) else null end,
      updated_at = pg_catalog.now()
  where user_id = p_user_id and game_account_id = p_game_account_id and source = p_source
    and status = 'in_progress' and lock_token = p_lock_token;
  return found;
end;
$$;

revoke all on function public.acquire_scheduled_sync_lock(uuid, uuid, text, integer) from public, anon, authenticated;
revoke all on function public.release_scheduled_sync_lock(uuid, uuid, text, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.acquire_scheduled_sync_lock(uuid, uuid, text, integer) to service_role;
grant execute on function public.release_scheduled_sync_lock(uuid, uuid, text, uuid, text, integer) to service_role;
