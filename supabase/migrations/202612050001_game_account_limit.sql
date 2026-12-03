create or replace function public.enforce_game_account_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_account_count integer;
begin
  perform 1
  from public.profiles
  where id = new.user_id
  for update;

  if not exists (
    select 1
    from public.game_accounts
    where user_id = new.user_id
      and genshin_uid = new.genshin_uid
  ) then
    select count(*) into v_account_count
    from public.game_accounts
    where user_id = new.user_id;

    if v_account_count >= 6 then
      raise exception using
        errcode = '23514',
        message = 'game_account_limit_reached';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists game_accounts_limit_before_insert on public.game_accounts;
create trigger game_accounts_limit_before_insert
  before insert on public.game_accounts
  for each row execute function public.enforce_game_account_limit();
