-- Kogi polling unit result sheets, typed in from IReV.
create table public.irev_sheets (
  election public.election not null,
  lga text not null,
  ward int not null check (ward >= 1),
  unit int not null check (unit between 1 and 999),
  ward_units int not null check (ward_units between 1 and 999),  -- polling units in the ward
  votes jsonb not null,
  entered_by uuid not null references public.profiles (id),
  entered_at timestamptz not null default now(),
  primary key (election, lga, ward, unit)
);
-- Presidential totals for states other than Kogi, each with its source.
create table public.state_totals (
  state text primary key check (lower(state) <> 'kogi'),
  votes jsonb not null,
  source text not null check (btrim(source) <> ''),
  entered_by uuid not null references public.profiles (id),
  entered_at timestamptz not null default now()
);
-- What was there before each correction.
create table public.irev_log (id bigint generated always as identity primary key, old jsonb not null, at timestamptz not null default now());
create function public.log_old() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.irev_log (old) values (to_jsonb(old)); return new; end $$;
create trigger log_sheet before update on public.irev_sheets for each row execute function public.log_old();
create trigger log_state before update on public.state_totals for each row execute function public.log_old();

alter table public.irev_sheets enable row level security;
alter table public.state_totals enable row level security;
alter table public.irev_log enable row level security;
revoke all on public.irev_sheets, public.state_totals, public.irev_log from anon, authenticated;
grant select on public.irev_sheets, public.state_totals to authenticated;
create policy "active users read sheets" on public.irev_sheets for select to authenticated using (public.my_role() is not null);
create policy "active users read states" on public.state_totals for select to authenticated using (public.my_role() is not null);

-- One row per ward, so the app never has to download thousands of sheets.
create view public.irev_wards with (security_invoker = true) as
select s.election, s.lga, s.ward, max(s.ward_units) as ward_units, count(*)::int as sheets,
  (select jsonb_object_agg(k, total) from (
     select v.key as k, sum(v.value::bigint) as total
     from public.irev_sheets x, jsonb_each_text(x.votes) v
     where x.election = s.election and x.lga = s.lga and x.ward = s.ward group by v.key) t) as votes
from public.irev_sheets s group by s.election, s.lga, s.ward;
revoke all on public.irev_wards from anon, authenticated;
grant select on public.irev_wards to authenticated;

create function public.check_votes(p_votes jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_votes) is distinct from 'object'
     or exists (select 1 from jsonb_each(p_votes) v where jsonb_typeof(v.value) <> 'number' or v.value::text !~ '^[0-9]{1,9}$')
     or (select array_agg(k order by k) from jsonb_object_keys(p_votes) k)
        is distinct from (select array_agg(code order by code) from public.parties where active) then
    raise exception 'BAD_VOTES';
  end if;
end $$;
revoke execute on function public.check_votes from public, anon, authenticated;

create function public.save_irev_sheet(p_election public.election, p_lga text, p_ward int, p_unit int,
  p_ward_units int, p_votes jsonb, p_replace boolean) returns void language plpgsql security definer set search_path = '' as $$
declare others int; units int; found_one boolean;
begin
  if coalesce(public.my_role() not in ('agent','supervisor','admin'), true) then raise exception 'NOT_ALLOWED'; end if;
  perform public.check_votes(p_votes);
  perform pg_advisory_xact_lock(hashtext('irev' || p_election::text || p_lga || p_ward::text));
  select count(*), max(ward_units) into others, units from public.irev_sheets
    where election = p_election and lga = p_lga and ward = p_ward and unit <> p_unit;
  select exists (select 1 from public.irev_sheets where election = p_election and lga = p_lga and ward = p_ward and unit = p_unit) into found_one;
  if found_one and not coalesce(p_replace, false) then raise exception 'DUPLICATE'; end if;
  if others > 0 and units <> p_ward_units then raise exception 'UNITS_DIFFER'; end if;
  if others + 1 > p_ward_units then raise exception 'TOO_MANY'; end if;
  insert into public.irev_sheets values (p_election, p_lga, p_ward, p_unit, p_ward_units, p_votes, auth.uid(), now())
  on conflict (election, lga, ward, unit) do update set ward_units = excluded.ward_units, votes = excluded.votes,
    entered_by = excluded.entered_by, entered_at = excluded.entered_at;
end $$;

create function public.save_state_total(p_state text, p_votes jsonb, p_source text, p_replace boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.my_role() not in ('supervisor','admin'), true) then raise exception 'NOT_ALLOWED'; end if;
  perform public.check_votes(p_votes);
  if not coalesce(p_replace, false) and exists (select 1 from public.state_totals where state = p_state) then
    raise exception 'DUPLICATE';
  end if;
  insert into public.state_totals values (p_state, p_votes, btrim(p_source), auth.uid(), now())
  on conflict (state) do update set votes = excluded.votes, source = excluded.source,
    entered_by = excluded.entered_by, entered_at = excluded.entered_at;
end $$;
revoke execute on function public.save_irev_sheet, public.save_state_total from public, anon;
grant execute on function public.save_irev_sheet, public.save_state_total to authenticated;
