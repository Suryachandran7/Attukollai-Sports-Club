create table if not exists public.whatsapp_notifications (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('team_entry', 'team_status')),
  team_id bigint,
  match_id bigint,
  payload jsonb not null default '{}'::jsonb,
  delivered_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists whatsapp_notifications_pending_idx
  on public.whatsapp_notifications (delivered_at, created_at);

create or replace function public.queue_team_whatsapp_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.whatsapp_notifications (kind, team_id, payload)
  values (
    'team_entry',
    new.id,
    jsonb_build_object(
      'name', new.name,
      'year', new.year,
      'status', new.status
    )
  );
  return new;
end;
$$;

drop trigger if exists team_whatsapp_notification on public.teams;
create trigger team_whatsapp_notification
after insert on public.teams
for each row execute function public.queue_team_whatsapp_notification();

alter table public.matches
  add column if not exists squad_photo_url text;

insert into storage.buckets (id, name, public)
values ('match-squad-photos', 'match-squad-photos', true)
on conflict (id) do update set public = true;

drop policy if exists "match squad photos public read" on storage.objects;
create policy "match squad photos public read"
on storage.objects for select
using (bucket_id = 'match-squad-photos');

drop policy if exists "admins upload match squad photos" on storage.objects;
create policy "admins upload match squad photos"
on storage.objects for insert
to authenticated
with check (bucket_id = 'match-squad-photos');

drop policy if exists "admins update match squad photos" on storage.objects;
create policy "admins update match squad photos"
on storage.objects for update
to authenticated
using (bucket_id = 'match-squad-photos');

drop policy if exists "admins delete match squad photos" on storage.objects;
create policy "admins delete match squad photos"
on storage.objects for delete
to authenticated
using (bucket_id = 'match-squad-photos');
