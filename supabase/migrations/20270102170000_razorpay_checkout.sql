alter table public.teams
  drop constraint if exists teams_payment_method_check;
alter table public.teams
  add constraint teams_payment_method_check
  check (payment_method in ('unspecified', 'online', 'cash', 'card'));

alter table public.team_contacts
  add column if not exists payment_order_id text,
  add column if not exists payment_id text,
  drop constraint if exists team_contacts_pay_method_check;
alter table public.team_contacts
  add constraint team_contacts_pay_method_check
  check (pay_method in ('cash', 'online', 'card'));

create or replace function public.register_team_with_payment(
  p_name text,
  p_captain text,
  p_phone text,
  p_players text,
  p_payment_method text,
  p_payment_ref text
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_team_id bigint;
  v_payment_method text := lower(btrim(coalesce(p_payment_method, '')));
  v_registration_method text;
  v_payment_ref text := nullif(regexp_replace(coalesce(p_payment_ref, ''), '[\s-]', '', 'g'), '');
begin
  if v_payment_method not in ('online', 'cash', 'card') then
    raise exception 'Choose UPI, card, or cash payment.';
  end if;
  if v_payment_method = 'online' and (
    v_payment_ref is null or v_payment_ref !~ '^[0-9]{12}$'
  ) then
    raise exception 'Enter the 12-digit UPI transaction ID after paying.';
  end if;

  if v_payment_method <> 'online' then
    v_payment_ref := null;
  else
    perform pg_advisory_xact_lock(hashtextextended(v_payment_ref, 0));
    if exists (
      select 1
      from public.team_contacts c
      join public.teams t on t.id = c.team_id
      where c.pay_ref = v_payment_ref and t.status <> 'rejected'
    ) then
      raise exception 'This UPI transaction ID was already used.';
    end if;
  end if;

  v_registration_method := case when v_payment_method = 'card' then 'cash' else v_payment_method end;
  if to_regprocedure('public.register_team(text,text,text,text,text,text)') is not null then
    execute 'select public.register_team($1, $2, $3, $4, $5, $6)'
      into v_team_id
      using p_name, p_captain, p_phone, p_players, v_registration_method, v_payment_ref;
  else
    execute 'select public.register_team($1, $2, $3, $4)'
      using p_name, p_captain, p_phone, p_players;
  end if;

  if v_team_id is null then
    select id into v_team_id
    from public.teams
    where year = public.tournament_year()
      and lower(name) = lower(btrim(p_name))
    order by created_at desc
    limit 1;
  end if;
  if v_team_id is null then
    raise exception 'The registered team could not be found.';
  end if;

  update public.team_contacts
  set pay_method = v_payment_method,
      pay_ref = v_payment_ref,
      paid = false,
      payment_order_id = null,
      payment_id = null
  where team_id = v_team_id;
  if not found then
    raise exception 'The registered team contact could not be found.';
  end if;

  update public.teams
  set payment_method = v_payment_method,
      payment_status = 'pending',
      entry_fee = 500
  where id = v_team_id;

  return v_team_id;
end;
$$;

revoke all on function public.register_team_with_payment(text, text, text, text, text, text) from public;
grant execute on function public.register_team_with_payment(text, text, text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
