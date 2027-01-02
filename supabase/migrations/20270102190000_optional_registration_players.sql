alter table public.team_contacts
  alter column players set default '';

update public.team_contacts
set players = ''
where players is null;

alter table public.team_contacts
  alter column players set not null;

do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.team_contacts'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%char_length(players)%'
  loop
    execute format('alter table public.team_contacts drop constraint %I', v_constraint.conname);
  end loop;
end;
$$;

alter table public.team_contacts
  add constraint team_contacts_players_length_check
  check (char_length(players) <= 300);

notify pgrst, 'reload schema';
