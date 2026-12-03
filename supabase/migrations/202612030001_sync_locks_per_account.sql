-- Add account-scoped locks and independent HoYoLAB domain status.
-- Legacy active locks with ambiguous account ownership abort the migration.

alter table public.sync_locks add column if not exists game_account_id uuid;

-- A legacy lock whose user no longer has any game account is an orphan and
-- cannot guard a valid account sync.
delete from public.sync_locks as legacy
where not exists (
  select 1 from public.game_accounts as ga where ga.user_id = legacy.user_id
);

-- Preserve and migrate old rows only when the user has exactly one account.
update public.sync_locks as legacy
set game_account_id = (
  select ga.id
  from public.game_accounts as ga
  where ga.user_id = legacy.user_id
)
where legacy.game_account_id is null
  and (select count(*) from public.game_accounts as ga where ga.user_id = legacy.user_id) = 1;

-- Expired, account-ambiguous legacy rows are no longer protecting work.
delete from public.sync_locks
where game_account_id is null
  and (status <> 'in_progress' or lease_expires_at is null or lease_expires_at <= now());

do $$
begin
  if exists (select 1 from public.sync_locks where game_account_id is null) then
    raise exception 'Cannot safely migrate active legacy sync lock: account ownership is ambiguous';
  end if;
end;
$$;

alter table public.sync_locks alter column game_account_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.sync_locks'::regclass
      and conname = 'sync_locks_game_account_id_fkey'
  ) then
    alter table public.sync_locks
      add constraint sync_locks_game_account_id_fkey
      foreign key (game_account_id) references public.game_accounts(id) on delete cascade;
  end if;

  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.sync_locks'::regclass
      and conname = 'sync_locks_pkey'
      and pg_get_constraintdef(oid) = 'PRIMARY KEY (user_id, source)'
  ) then
    alter table public.sync_locks drop constraint sync_locks_pkey;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.sync_locks'::regclass
      and contype = 'p'
      and pg_get_constraintdef(oid) = 'PRIMARY KEY (user_id, game_account_id, source)'
  ) then
    alter table public.sync_locks
      add constraint sync_locks_pkey primary key (user_id, game_account_id, source);
  end if;
end;
$$;

alter table public.sync_locks drop constraint if exists sync_locks_status_check;
alter table public.sync_locks add constraint sync_locks_status_check
  check (status in ('in_progress', 'succeeded', 'partial', 'failed_auth', 'failed_upstream', 'failed_timeout'));

-- Locks are readable by their owner; only the SECURITY DEFINER RPCs may write.
do $$
declare policy_row record;
begin
  for policy_row in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'sync_locks'
  loop
    execute format('drop policy %I on public.sync_locks', policy_row.policyname);
  end loop;
end;
$$;
revoke all on table public.sync_locks from public, authenticated, anon;
grant select on table public.sync_locks to authenticated;
create policy sync_locks_owner_select on public.sync_locks for select
  using (user_id = (select auth.uid()));

create table if not exists public.hoyolab_domain_sync_status (
  game_account_id uuid not null references public.game_accounts(id) on delete cascade,
  source text not null default 'hoyolab' check (source = 'hoyolab'),
  domain text not null check (domain in (
    'account_discovery', 'statistics', 'exploration', 'activities', 'characters',
    'abyss_current', 'abyss_previous', 'character_detail'
  )),
  status text not null,
  last_attempt_at timestamptz not null,
  fetched_at timestamptz,
  retcode integer,
  item_count integer,
  updated_at timestamptz not null default now(),
  primary key (game_account_id, source, domain)
);
alter table public.hoyolab_domain_sync_status enable row level security;
alter table public.hoyolab_domain_sync_status add column if not exists error_code text;
grant select, insert, update, delete on table public.hoyolab_domain_sync_status to authenticated;
drop policy if exists hoyolab_domain_sync_status_owner_all on public.hoyolab_domain_sync_status;
create policy hoyolab_domain_sync_status_owner_all on public.hoyolab_domain_sync_status for all
  using (exists (
    select 1 from public.game_accounts as ga
    where ga.id = hoyolab_domain_sync_status.game_account_id and ga.user_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.game_accounts as ga
    where ga.id = hoyolab_domain_sync_status.game_account_id and ga.user_id = (select auth.uid())
  ));

drop function if exists public.acquire_sync_lock(text, integer);
drop function if exists public.release_sync_lock(text, uuid, text, integer);

create or replace function public.acquire_sync_lock(
  p_game_account_id uuid,
  p_source text,
  p_lease_seconds integer default 55
)
returns table (acquired boolean, lock_token uuid, reason text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_token uuid := pg_catalog.gen_random_uuid();
  v_acquired_token uuid;
  v_reason text;
begin
  if v_user_id is null then
    return query select false, null::uuid, 'unauthenticated'::text;
    return;
  end if;
  if p_source <> 'hoyolab' then raise exception 'invalid_source'; end if;
  if p_lease_seconds is null or p_lease_seconds < 1 or p_lease_seconds > 55 then
    raise exception 'invalid_lease_seconds';
  end if;
  if not exists (
    select 1 from public.game_accounts as ga
    where ga.id = p_game_account_id and ga.user_id = v_user_id
  ) then
    return query select false, null::uuid, 'account_not_owned'::text;
    return;
  end if;

  insert into public.sync_locks as current_lock
    (user_id, game_account_id, source, status, lock_token, lease_expires_at, cooldown_until, updated_at)
  values (
    v_user_id, p_game_account_id, p_source, 'in_progress', v_token,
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
  where lock_row.user_id = v_user_id and lock_row.game_account_id = p_game_account_id
    and lock_row.source = p_source;
  return query select false, null::uuid, coalesce(v_reason, 'already_running');
end;
$$;

create or replace function public.release_sync_lock(
  p_game_account_id uuid,
  p_source text,
  p_lock_token uuid,
  p_new_status text,
  p_cooldown_seconds integer default 0
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then return false; end if;
  if p_source <> 'hoyolab' then raise exception 'invalid_source'; end if;
  if p_new_status not in ('succeeded', 'partial', 'failed_auth', 'failed_upstream', 'failed_timeout') then
    raise exception 'invalid_lock_status';
  end if;
  if p_cooldown_seconds is null or p_cooldown_seconds < 0 or p_cooldown_seconds > 604800 then
    raise exception 'invalid_cooldown_seconds';
  end if;
  update public.sync_locks
  set status = p_new_status, lock_token = null, lease_expires_at = null,
      cooldown_until = case when p_cooldown_seconds > 0
        then pg_catalog.now() + pg_catalog.make_interval(secs => p_cooldown_seconds) else null end,
      updated_at = pg_catalog.now()
  where user_id = v_user_id and game_account_id = p_game_account_id and source = p_source
    and status = 'in_progress' and lock_token = p_lock_token;
  return found;
end;
$$;

revoke all on function public.acquire_sync_lock(uuid, text, integer) from public, anon;
revoke all on function public.release_sync_lock(uuid, text, uuid, text, integer) from public, anon;
grant execute on function public.acquire_sync_lock(uuid, text, integer) to authenticated;
grant execute on function public.release_sync_lock(uuid, text, uuid, text, integer) to authenticated;
