-- TEYVAT NEXUS initial multi-user schema.
-- All user-facing tables are protected by owner-scoped RLS. Credentials are not stored here.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  genshin_uid text not null,
  server_region text not null,
  nickname text,
  adventure_rank integer,
  is_primary boolean not null default false,
  verification_status text not null default 'unverified',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, genshin_uid)
);

create table if not exists public.integration_status (
  id uuid primary key default gen_random_uuid(),
  game_account_id uuid not null references public.game_accounts(id) on delete cascade,
  source text not null check (source in ('hoyolab', 'enka', 'akasha', 'uigf')),
  status text not null,
  last_success_at timestamptz,
  last_attempt_at timestamptz,
  last_error_code text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (game_account_id, source)
);

create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  game_account_id uuid not null references public.game_accounts(id) on delete cascade,
  genshin_character_id integer not null,
  name text not null,
  element text,
  rarity integer,
  created_at timestamptz not null default now(),
  unique (game_account_id, genshin_character_id),
  unique (id, game_account_id)
);

create table if not exists public.character_source_states (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null,
  game_account_id uuid not null references public.game_accounts(id) on delete cascade,
  source text not null check (source in ('hoyolab', 'enka', 'akasha')),
  availability_status text not null default 'available',
  level integer,
  constellation integer,
  friendship_level integer,
  equipment_jsonb jsonb not null default '{}'::jsonb,
  attributes_jsonb jsonb not null default '{}'::jsonb,
  extra_data_jsonb jsonb not null default '{}'::jsonb,
  source_updated_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (character_id, source),
  foreign key (character_id, game_account_id)
    references public.characters(id, game_account_id) on delete cascade
);

create table if not exists public.character_build_snapshots (
  id uuid primary key default gen_random_uuid(),
  game_account_id uuid not null references public.game_accounts(id) on delete cascade,
  genshin_character_id integer not null,
  source text not null,
  build_hash text not null,
  equipment_snapshot jsonb not null,
  attributes_snapshot jsonb not null,
  captured_at timestamptz not null default now(),
  unique (game_account_id, genshin_character_id, source, build_hash)
);

create table if not exists public.account_records (
  id uuid primary key default gen_random_uuid(),
  game_account_id uuid not null references public.game_accounts(id) on delete cascade,
  record_type text not null check (record_type in ('statistics', 'exploration', 'abyss')),
  period_key text not null default 'current',
  payload_jsonb jsonb not null,
  source_updated_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (game_account_id, record_type, period_key)
);

create table if not exists public.wish_records (
  id uuid primary key default gen_random_uuid(),
  game_account_id uuid not null references public.game_accounts(id) on delete cascade,
  uigf_wish_id text not null,
  gacha_type text not null,
  item_name text not null,
  item_type text not null,
  rank_type integer not null,
  pity_count integer,
  is_50_50_won boolean,
  pulled_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (game_account_id, uigf_wish_id)
);

create table if not exists public.sync_locks (
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('hoyolab', 'enka', 'akasha', 'uigf')),
  status text not null check (status in ('in_progress', 'succeeded', 'failed_auth', 'failed_upstream', 'failed_timeout')),
  lock_token uuid,
  lease_expires_at timestamptz,
  cooldown_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, source)
);

create index if not exists game_accounts_user_id_idx on public.game_accounts(user_id);
create index if not exists integration_status_game_account_id_idx on public.integration_status(game_account_id);
create index if not exists characters_game_account_id_idx on public.characters(game_account_id);
create index if not exists character_source_states_game_account_id_idx on public.character_source_states(game_account_id);
create index if not exists character_build_snapshots_game_account_id_idx on public.character_build_snapshots(game_account_id);
create index if not exists account_records_game_account_id_idx on public.account_records(game_account_id);
create index if not exists wish_records_game_account_id_pulled_at_idx on public.wish_records(game_account_id, pulled_at desc);
create index if not exists sync_locks_lease_expires_at_idx on public.sync_locks(lease_expires_at);

alter table public.profiles enable row level security;
alter table public.game_accounts enable row level security;
alter table public.integration_status enable row level security;
alter table public.characters enable row level security;
alter table public.character_source_states enable row level security;
alter table public.character_build_snapshots enable row level security;
alter table public.account_records enable row level security;
alter table public.wish_records enable row level security;
alter table public.sync_locks enable row level security;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.game_accounts to authenticated;
grant select, insert, update, delete on table public.integration_status to authenticated;
grant select, insert, update, delete on table public.characters to authenticated;
grant select, insert, update, delete on table public.character_source_states to authenticated;
grant select, insert, update, delete on table public.character_build_snapshots to authenticated;
grant select, insert, update, delete on table public.account_records to authenticated;
grant select, insert, update, delete on table public.wish_records to authenticated;
grant select, insert, update, delete on table public.sync_locks to authenticated;

drop policy if exists profiles_owner_all on public.profiles;
create policy profiles_owner_all on public.profiles for all
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists game_accounts_owner_all on public.game_accounts;
create policy game_accounts_owner_all on public.game_accounts for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists integration_status_owner_all on public.integration_status;
create policy integration_status_owner_all on public.integration_status for all
  using (exists (
    select 1 from public.game_accounts ga
    where ga.id = integration_status.game_account_id and ga.user_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.game_accounts ga
    where ga.id = integration_status.game_account_id and ga.user_id = (select auth.uid())
  ));

drop policy if exists characters_owner_all on public.characters;
create policy characters_owner_all on public.characters for all
  using (exists (
    select 1 from public.game_accounts ga
    where ga.id = characters.game_account_id and ga.user_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.game_accounts ga
    where ga.id = characters.game_account_id and ga.user_id = (select auth.uid())
  ));

drop policy if exists character_source_states_owner_all on public.character_source_states;
create policy character_source_states_owner_all on public.character_source_states for all
  using (exists (
    select 1 from public.game_accounts ga
    where ga.id = character_source_states.game_account_id and ga.user_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.game_accounts ga
    where ga.id = character_source_states.game_account_id and ga.user_id = (select auth.uid())
  ));

drop policy if exists character_build_snapshots_owner_all on public.character_build_snapshots;
create policy character_build_snapshots_owner_all on public.character_build_snapshots for all
  using (exists (
    select 1 from public.game_accounts ga
    where ga.id = character_build_snapshots.game_account_id and ga.user_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.game_accounts ga
    where ga.id = character_build_snapshots.game_account_id and ga.user_id = (select auth.uid())
  ));

drop policy if exists account_records_owner_all on public.account_records;
create policy account_records_owner_all on public.account_records for all
  using (exists (
    select 1 from public.game_accounts ga
    where ga.id = account_records.game_account_id and ga.user_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.game_accounts ga
    where ga.id = account_records.game_account_id and ga.user_id = (select auth.uid())
  ));

drop policy if exists wish_records_owner_all on public.wish_records;
create policy wish_records_owner_all on public.wish_records for all
  using (exists (
    select 1 from public.game_accounts ga
    where ga.id = wish_records.game_account_id and ga.user_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.game_accounts ga
    where ga.id = wish_records.game_account_id and ga.user_id = (select auth.uid())
  ));

drop policy if exists sync_locks_owner_all on public.sync_locks;
create policy sync_locks_owner_all on public.sync_locks for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.acquire_sync_lock(
  p_source text,
  p_lease_seconds integer default 45
)
returns table (acquired boolean, lock_token uuid, reason text)
language plpgsql
security definer
set search_path = ''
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
  if p_source not in ('hoyolab', 'enka', 'akasha', 'uigf') then
    raise exception 'invalid_source';
  end if;
  if p_lease_seconds is null or p_lease_seconds < 1 or p_lease_seconds > 300 then
    raise exception 'invalid_lease_seconds';
  end if;

  insert into public.sync_locks as current_lock
    (user_id, source, status, lock_token, lease_expires_at, cooldown_until, updated_at)
  values
    (v_user_id, p_source, 'in_progress', v_token,
     pg_catalog.now() + pg_catalog.make_interval(secs => p_lease_seconds), null, pg_catalog.now())
  on conflict (user_id, source) do update
    set status = 'in_progress',
        lock_token = excluded.lock_token,
        lease_expires_at = excluded.lease_expires_at,
        cooldown_until = null,
        updated_at = pg_catalog.now()
    where (current_lock.status <> 'in_progress'
       or current_lock.lease_expires_at is null
       or current_lock.lease_expires_at <= pg_catalog.now())
      and (current_lock.cooldown_until is null
       or current_lock.cooldown_until <= pg_catalog.now())
  returning current_lock.lock_token into v_acquired_token;

  if v_acquired_token is not null then
    return query select true, v_acquired_token, 'acquired'::text;
    return;
  end if;

  select case
    when lock_row.cooldown_until > pg_catalog.now() then 'cooldown'
    else 'already_running'
  end
  into v_reason
  from public.sync_locks as lock_row
  where lock_row.user_id = v_user_id and lock_row.source = p_source;

  return query select false, null::uuid, coalesce(v_reason, 'already_running');
end;
$$;

create or replace function public.release_sync_lock(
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
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then return false; end if;
  if p_source not in ('hoyolab', 'enka', 'akasha', 'uigf') then
    raise exception 'invalid_source';
  end if;
  if p_new_status not in ('succeeded', 'failed_auth', 'failed_upstream', 'failed_timeout') then
    raise exception 'invalid_lock_status';
  end if;
  if p_cooldown_seconds is null or p_cooldown_seconds < 0 or p_cooldown_seconds > 604800 then
    raise exception 'invalid_cooldown_seconds';
  end if;

  update public.sync_locks
  set status = p_new_status,
      lock_token = null,
      lease_expires_at = null,
      cooldown_until = case
        when p_cooldown_seconds > 0 then pg_catalog.now() + pg_catalog.make_interval(secs => p_cooldown_seconds)
        else null
      end,
      updated_at = pg_catalog.now()
  where user_id = v_user_id
    and source = p_source
    and status = 'in_progress'
    and lock_token = p_lock_token;

  return found;
end;
$$;

revoke all on function public.acquire_sync_lock(text, integer) from public, anon;
revoke all on function public.release_sync_lock(text, uuid, text, integer) from public, anon;
grant execute on function public.acquire_sync_lock(text, integer) to authenticated;
grant execute on function public.release_sync_lock(text, uuid, text, integer) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), nullif(new.raw_user_meta_data ->> 'name', ''))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
