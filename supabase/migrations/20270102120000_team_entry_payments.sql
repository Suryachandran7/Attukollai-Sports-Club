alter table public.teams
  add column if not exists payment_method text not null default 'unspecified',
  add column if not exists payment_status text not null default 'unrecorded',
  add column if not exists entry_fee integer not null default 500;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'teams_payment_method_check'
      and conrelid = 'public.teams'::regclass
  ) then
    alter table public.teams
      add constraint teams_payment_method_check
      check (payment_method in ('unspecified', 'online', 'cash'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'teams_payment_status_check'
      and conrelid = 'public.teams'::regclass
  ) then
    alter table public.teams
      add constraint teams_payment_status_check
      check (payment_status in ('unrecorded', 'pending', 'paid'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'teams_entry_fee_check'
      and conrelid = 'public.teams'::regclass
  ) then
    alter table public.teams
      add constraint teams_entry_fee_check
      check (entry_fee = 500);
  end if;
end;
$$;

create or replace function public.register_team_with_payment(
  p_name text,
  p_captain text,
  p_phone text,
  p_players text,
  p_payment_method text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_team_id bigint;
begin
  if p_payment_method is null or p_payment_method not in ('online', 'cash') then
    raise exception 'Choose online or cash payment.';
  end if;

  perform public.register_team(p_name, p_captain, p_phone, p_players);

  select id into v_team_id
  from public.teams
  where year = public.tournament_year()
    and lower(name) = lower(btrim(p_name))
  order by created_at desc
  limit 1;

  if v_team_id is null then
    raise exception 'The registered team could not be found.';
  end if;

  update public.teams
  set payment_method = p_payment_method,
      payment_status = 'pending',
      entry_fee = 500
  where id = v_team_id;
end;
$$;

revoke all on function public.register_team_with_payment(text, text, text, text, text) from public;
grant execute on function public.register_team_with_payment(text, text, text, text, text) to anon, authenticated;
