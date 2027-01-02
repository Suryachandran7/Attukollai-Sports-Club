create extension if not exists pg_net;

alter table public.teams
  add column if not exists payment_method text not null default 'unspecified',
  add column if not exists payment_status text not null default 'unrecorded',
  add column if not exists entry_fee integer not null default 500;

alter table public.team_contacts
  add column if not exists pay_method text,
  add column if not exists pay_ref text,
  add column if not exists paid boolean not null default false,
  add column if not exists payment_order_id text,
  add column if not exists payment_id text;

update public.team_contacts c
set pay_method = case t.payment_method when 'online' then 'online' else 'cash' end
from public.teams t
where t.id = c.team_id and c.pay_method is null;

update public.team_contacts c
set paid = true
from public.teams t
where t.id = c.team_id and t.payment_status = 'paid' and not c.paid;

update public.teams t
set payment_method = c.pay_method,
    payment_status = case when c.paid then 'paid' else 'pending' end
from public.team_contacts c
where c.team_id = t.id
  and t.payment_method = 'unspecified'
  and (c.pay_method = 'online' or c.paid);

alter table public.team_contacts
  alter column pay_method set default 'cash',
  alter column pay_method set not null;

alter table public.team_contacts
  drop constraint if exists team_contacts_pay_method_check;
alter table public.team_contacts
  add constraint team_contacts_pay_method_check
  check (pay_method in ('cash', 'online', 'card'));

alter table public.teams
  drop constraint if exists teams_payment_method_check;
alter table public.teams
  add constraint teams_payment_method_check
  check (payment_method in ('unspecified', 'online', 'cash', 'card'));

create or replace function public.sync_team_payment_from_contact()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  update public.teams
  set payment_method = new.pay_method,
      payment_status = case when new.paid then 'paid' else 'pending' end,
      entry_fee = 500
  where id = new.team_id;
  return new;
end;
$$;

create or replace function public.sync_contact_payment_from_team()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  update public.team_contacts
  set pay_method = case when new.payment_method in ('cash', 'online', 'card') then new.payment_method else pay_method end,
      paid = (new.payment_status = 'paid')
  where team_id = new.id
    and (pay_method is distinct from case when new.payment_method in ('cash', 'online', 'card') then new.payment_method else pay_method end
      or paid is distinct from (new.payment_status = 'paid'));
  return new;
end;
$$;

drop trigger if exists team_contacts_sync_payment on public.team_contacts;
create trigger team_contacts_sync_payment
after insert or update of pay_method, pay_ref, paid on public.team_contacts
for each row execute function public.sync_team_payment_from_contact();

drop trigger if exists teams_sync_payment on public.teams;
create trigger teams_sync_payment
after update of payment_method, payment_status on public.teams
for each row execute function public.sync_contact_payment_from_team();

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
  if v_payment_method in ('cash', 'card') then
    v_payment_ref := null;
  elsif v_payment_method = 'online' then
    perform pg_advisory_xact_lock(hashtextextended(v_payment_ref, 0));
  end if;
  if v_payment_method = 'online' and exists (
    select 1
    from public.team_contacts c
    join public.teams t on t.id = c.team_id
    where c.pay_ref = v_payment_ref and t.status <> 'rejected'
  ) then
    raise exception 'This UPI transaction ID was already used.';
  end if;

  if to_regprocedure('public.register_team(text,text,text,text,text,text)') is not null then
    execute 'select public.register_team($1, $2, $3, $4, $5, $6)'
      into v_team_id
      using p_name, p_captain, p_phone, p_players,
        case when v_payment_method = 'card' then 'cash' else v_payment_method end,
        v_payment_ref;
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
begin
  perform public.register_team_with_payment(
    p_name,
    p_captain,
    p_phone,
    p_players,
    p_payment_method,
    null
  );
end;
$$;

revoke all on function public.register_team_with_payment(text, text, text, text, text) from public;
grant execute on function public.register_team_with_payment(text, text, text, text, text) to anon, authenticated;

do $$
begin
  if to_regprocedure('public.register_team(text,text,text,text)') is not null then
    execute 'revoke all on function public.register_team(text, text, text, text) from public, anon, authenticated';
  end if;
end;
$$;

create or replace function public.admin_set_team_paid(p_team_id bigint, p_paid boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.';
  end if;

  update public.team_contacts
  set paid = p_paid
  where team_id = p_team_id;
  if not found then
    raise exception 'Payment record for team % was not found.', p_team_id;
  end if;
end;
$$;

revoke all on function public.admin_set_team_paid(bigint, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_team_paid(bigint, boolean) to authenticated;

alter table public.matches
  add column if not exists squad_photo_url text,
  add column if not exists photo_url text;

update public.matches
set squad_photo_url = photo_url
where squad_photo_url is null and photo_url is not null;

update public.matches
set photo_url = squad_photo_url
where photo_url is null and squad_photo_url is not null;

create or replace function public.sync_match_photo_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    new.squad_photo_url := coalesce(new.squad_photo_url, new.photo_url);
    new.photo_url := coalesce(new.photo_url, new.squad_photo_url);
  elsif new.photo_url is distinct from old.photo_url
    and new.squad_photo_url is not distinct from old.squad_photo_url then
    new.squad_photo_url := new.photo_url;
  elsif new.squad_photo_url is distinct from old.squad_photo_url
    and new.photo_url is not distinct from old.photo_url then
    new.photo_url := new.squad_photo_url;
  end if;
  return new;
end;
$$;

drop trigger if exists matches_sync_photo_columns on public.matches;
create trigger matches_sync_photo_columns
before insert or update of squad_photo_url, photo_url on public.matches
for each row execute function public.sync_match_photo_columns();

insert into storage.buckets (id, name, public)
values ('match-squad-photos', 'match-squad-photos', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('match-photos', 'match-photos', true)
on conflict (id) do update set public = true;

create schema if not exists private;
create table if not exists private.settings (
  key text primary key,
  value text not null
);
alter table private.settings enable row level security;
revoke all on schema private from public, anon, authenticated;
revoke all on private.settings from public, anon, authenticated, service_role;

create table if not exists private.whatsapp_team_deliveries (
  team_id bigint primary key references public.teams (id) on delete cascade,
  claimed_at timestamptz not null default now(),
  delivered_at timestamptz
);
alter table private.whatsapp_team_deliveries enable row level security;
revoke all on private.whatsapp_team_deliveries from public, anon, authenticated, service_role;

insert into private.settings (key, value)
values ('bot_url', 'https://wcykhyzmjkezpocxpjdb.supabase.co/functions/v1/whatsapp')
on conflict (key) do nothing;

update private.settings
set value = 'https://wcykhyzmjkezpocxpjdb.supabase.co/functions/v1/whatsapp'
where key = 'bot_url'
  and value = 'https://wcykhyzmjkezpocxpjidb.supabase.co/functions/v1/whatsapp';

insert into private.settings (key, value)
values ('bot_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

create or replace function public.bot_secret_ok(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.settings
    where key = 'bot_secret' and value = p_secret
  )
$$;

create or replace function public.claim_whatsapp_team_notification(p_team_id bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claimed boolean;
  v_delivered_at timestamptz;
begin
  insert into private.whatsapp_team_deliveries (team_id)
  values (p_team_id)
  on conflict (team_id) do update
  set claimed_at = now()
  where private.whatsapp_team_deliveries.delivered_at is null
    and private.whatsapp_team_deliveries.claimed_at < now() - interval '2 minutes'
  returning true into v_claimed;

  if found then
    return 'claimed';
  end if;

  select delivered_at into v_delivered_at
  from private.whatsapp_team_deliveries
  where team_id = p_team_id;
  return case when v_delivered_at is null then 'processing' else 'delivered' end;
end;
$$;

create or replace function public.complete_whatsapp_team_notification(p_team_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.whatsapp_team_deliveries
  set delivered_at = now()
  where team_id = p_team_id
$$;

create or replace function public.release_whatsapp_team_notification(p_team_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.whatsapp_team_deliveries
  where team_id = p_team_id and delivered_at is null
$$;

create or replace function public.dispatch_whatsapp_notification()
returns trigger
language plpgsql
security definer
set search_path = public, private, net, pg_temp
as $$
begin
  if new.kind = 'team_entry' then
    perform net.http_post(
      url := (select value from private.settings where key = 'bot_url'),
      body := jsonb_build_object(
        'kind', new.kind,
        'team_id', new.team_id,
        'notification_id', new.id
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-atk-secret', (select value from private.settings where key = 'bot_secret')
      ),
      timeout_milliseconds := 10000
    );
  end if;
  return new;
exception when others then
  raise warning 'WhatsApp notification dispatch failed: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists whatsapp_notifications_dispatch on public.whatsapp_notifications;
create trigger whatsapp_notifications_dispatch
after insert on public.whatsapp_notifications
for each row execute function public.dispatch_whatsapp_notification();

revoke all on function public.bot_secret_ok(text) from public, anon, authenticated;
grant execute on function public.bot_secret_ok(text) to service_role;
revoke all on function public.claim_whatsapp_team_notification(bigint) from public, anon, authenticated;
grant execute on function public.claim_whatsapp_team_notification(bigint) to service_role;
revoke all on function public.complete_whatsapp_team_notification(bigint) from public, anon, authenticated;
grant execute on function public.complete_whatsapp_team_notification(bigint) to service_role;
revoke all on function public.release_whatsapp_team_notification(bigint) from public, anon, authenticated;
grant execute on function public.release_whatsapp_team_notification(bigint) to service_role;
revoke all on function public.dispatch_whatsapp_notification() from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
