alter table public.matches
  add column if not exists team_a_players text not null default '',
  add column if not exists team_b_players text not null default '',
  add column if not exists team_a_photo_url text,
  add column if not exists team_b_photo_url text;

notify pgrst, 'reload schema';
