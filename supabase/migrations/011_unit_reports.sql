-- Admin switches, field agent assignments, polling unit reports with GPS checks, candidate photos.
-- Run after 010_field_role.sql.

-- Switches the admin sets under Settings. One row.
create table public.app_settings (
  id boolean primary key default true check (id),
  reporting_level text not null default 'lga' check (reporting_level in ('lga', 'unit', 'both')),
  gps_mode text not null default 'record' check (gps_mode in ('off', 'record', 'require')),
  gps_radius_m int not null default 1000 check (gps_radius_m between 50 and 50000),
  photo_required boolean not null default false,
  show_candidates boolean not null default true,
  show_candidate_photos boolean not null default false,
  state_assembly boolean not null default false,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
insert into public.app_settings default values;
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to authenticated;
create policy "active users read settings" on public.app_settings for select to authenticated
  using (public.my_role() is not null);

-- Where a field agent reports from. No ward means any ward in the LGA; no unit means any unit in the ward.
alter table public.profiles
  add column assigned_lga text not null default '',
  add column assigned_ward int check (assigned_ward between 1 and 99),
  add column assigned_unit int check (assigned_unit between 1 and 999);

-- GPS point and registered voters per polling unit, imported by the admin from INEC's workbook.
create table public.unit_info (
  lga text not null,
  ward int not null check (ward >= 1),
  unit int not null check (unit between 1 and 999),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  registered int check (registered >= 0),
  primary key (lga, ward, unit)
);
alter table public.unit_info enable row level security;
revoke all on public.unit_info from anon, authenticated;
grant select on public.unit_info to authenticated;
create policy "active users read unit info" on public.unit_info for select to authenticated
  using (public.my_role() is not null);

-- One result per polling unit and election, from a field agent's phone or typed at the desk.
create table public.unit_reports (
  id bigint generated always as identity primary key,
  election public.election not null,
  lga text not null,
  ward int not null check (ward >= 1),
  unit int not null check (unit between 1 and 999),
  registered int not null check (registered >= 0),
  accredited int not null check (accredited >= 0),
  rejected int not null check (rejected >= 0),
  votes jsonb not null,
  message text,
  sheet_path text,
  lat double precision,
  lng double precision,
  accuracy_m real,
  -- none: no location; desk: typed in the server room; ok: within range of the unit;
  -- far: further than the admin's limit; outside: not in Kogi; no_unit_location: the unit has no GPS point on file.
  gps_check text not null default 'none' check (gps_check in ('none', 'desk', 'ok', 'far', 'outside', 'no_unit_location')),
  gps_distance_m int,
  status public.report_status not null default 'pending',
  return_reason text,
  entered_by uuid not null references public.profiles (id),
  entered_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz
);
create unique index unit_reports_one_live on public.unit_reports (election, lga, ward, unit) where status <> 'returned';
create index unit_reports_by_status on public.unit_reports (election, status, lga);
create index unit_reports_by_agent on public.unit_reports (entered_by, id desc);
create index unit_reports_by_time on public.unit_reports (entered_at desc);
alter table public.unit_reports enable row level security;
revoke all on public.unit_reports from anon, authenticated;
grant select on public.unit_reports to authenticated;
create policy "read unit reports by role" on public.unit_reports for select to authenticated using (
  public.my_role() in ('supervisor', 'admin')
  or (public.my_role() in ('agent', 'field') and entered_by = auth.uid())
  or (public.my_role() = 'client' and status = 'approved'));

create table public.unit_report_events (
  id bigint generated always as identity primary key,
  report_id bigint not null references public.unit_reports,
  action public.report_status not null,
  reason text,
  by_user uuid not null references public.profiles (id),
  at timestamptz not null default now()
);
create index unit_report_events_by_time on public.unit_report_events (at desc);
alter table public.unit_report_events enable row level security;
revoke all on public.unit_report_events from anon, authenticated;
grant select on public.unit_report_events to authenticated;
create policy "supervisors read unit events" on public.unit_report_events for select to authenticated
  using (public.my_role() in ('supervisor', 'admin'));

-- Indexes the existing screens lean on.
create index if not exists reports_by_status on public.reports (election, status, lga);
create index if not exists report_events_by_time on public.report_events (at desc);
create index if not exists irev_sheets_by_time on public.irev_sheets (entered_at desc);

-- Field agents may upload result-sheet photos into their own folder.
drop policy if exists "upload own sheet" on storage.objects;
create policy "upload own sheet" on storage.objects for insert to authenticated with check (
  bucket_id = 'sheets' and public.my_role() in ('agent', 'admin', 'field')
  and (storage.foldername(name))[1] = auth.uid()::text);

-- Distance in metres between two points (haversine).
create function public.metres(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

create function public.submit_unit_report(
  p_election public.election, p_lga text, p_ward int, p_unit int, p_registered int, p_accredited int, p_rejected int,
  p_votes jsonb, p_sheet_path text, p_message text, p_lat double precision, p_lng double precision, p_accuracy real
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles; s public.app_settings; info public.unit_info;
  total bigint; new_id bigint; chk text := 'none'; dist int; v_lat double precision; v_lng double precision;
begin
  select * into me from public.profiles where id = auth.uid() and active;
  if not found or me.role not in ('field', 'agent', 'admin') then raise exception 'NOT_ALLOWED'; end if;
  select * into s from public.app_settings;
  if s.reporting_level = 'lga' then raise exception 'UNITS_OFF'; end if;
  if p_lga is null or p_ward is null or p_unit is null or p_registered is null or p_accredited is null or p_rejected is null then
    raise exception 'MISSING';
  end if;
  if me.role = 'field' and (me.assigned_lga is distinct from p_lga
      or (me.assigned_ward is not null and me.assigned_ward <> p_ward)
      or (me.assigned_unit is not null and me.assigned_unit <> p_unit)) then
    raise exception 'NOT_ASSIGNED';
  end if;
  perform public.check_votes(p_votes);
  select coalesce(sum(value::bigint), 0) into total from jsonb_each_text(p_votes);
  if p_accredited > p_registered then raise exception 'OVER_REGISTERED'; end if;
  if total + p_rejected > p_accredited then raise exception 'OVER_ACCREDITED'; end if;
  if p_sheet_path is not null and p_sheet_path not like auth.uid()::text || '/%' then raise exception 'BAD_PHOTO'; end if;
  if s.photo_required and p_sheet_path is null then raise exception 'PHOTO_REQUIRED'; end if;

  -- Location: judged here, not in the browser, against the unit's GPS point if one is on file.
  if me.role <> 'field' then
    chk := 'desk';
  elsif s.gps_mode <> 'off' then
    if p_lat is null or p_lng is null then
      if s.gps_mode = 'require' then raise exception 'GPS_REQUIRED'; end if;
    else
      v_lat := p_lat; v_lng := p_lng;
      select * into info from public.unit_info u where u.lga = p_lga and u.ward = p_ward and u.unit = p_unit;
      if v_lat not between 6.4 and 8.8 or v_lng not between 5.3 and 7.95 then
        chk := 'outside';
      elsif info.lat is null or info.lng is null then
        chk := 'no_unit_location';
      else
        dist := round(public.metres(v_lat, v_lng, info.lat, info.lng));
        chk := case when dist <= s.gps_radius_m then 'ok' else 'far' end;
      end if;
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext(p_election::text || p_lga || p_ward || '/' || p_unit));
  if exists (select 1 from public.unit_reports r where r.election = p_election and r.lga = p_lga
             and r.ward = p_ward and r.unit = p_unit and r.status <> 'returned') then
    raise exception 'DUPLICATE';
  end if;
  insert into public.unit_reports (election, lga, ward, unit, registered, accredited, rejected, votes, message, sheet_path,
                                   lat, lng, accuracy_m, gps_check, gps_distance_m, entered_by)
  values (p_election, p_lga, p_ward, p_unit, p_registered, p_accredited, p_rejected, p_votes,
          nullif(left(btrim(p_message), 4000), ''), p_sheet_path, v_lat, v_lng, case when v_lat is null then null else p_accuracy end,
          chk, dist, auth.uid())
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.submit_unit_report from public, anon;
grant execute on function public.submit_unit_report to authenticated;

create function public.review_unit_report(
  p_id bigint, p_from public.report_status, p_to public.report_status, p_reason text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare r public.unit_reports; why text := nullif(btrim(p_reason), '');
begin
  if coalesce(public.my_role() not in ('supervisor', 'admin'), true) then raise exception 'NOT_ALLOWED'; end if;
  select * into r from public.unit_reports where id = p_id for update;
  if not found or r.status is distinct from p_from then raise exception 'CHANGED'; end if;
  if not coalesce((p_from = 'pending' and p_to in ('approved', 'returned'))
               or (p_from = 'approved' and p_to = 'returned'), false) then raise exception 'BAD_MOVE'; end if;
  if p_to = 'approved' and r.entered_by = auth.uid() then raise exception 'OWN_ENTRY'; end if;
  if p_to = 'returned' and why is null then raise exception 'NO_REASON'; end if;
  update public.unit_reports set status = p_to, return_reason = case when p_to = 'returned' then why end,
    reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  insert into public.unit_report_events (report_id, action, reason, by_user) values (p_id, p_to, why, auth.uid());
end $$;
revoke execute on function public.review_unit_report from public, anon;
grant execute on function public.review_unit_report to authenticated;

-- Approved polling unit results added up per LGA in the database, so screens fetch 21 rows, not thousands.
create view public.unit_totals with (security_invoker = true) as
with base as (
  select election, lga, count(*)::int as units, sum(registered)::bigint as registered,
         sum(accredited)::bigint as accredited, sum(rejected)::bigint as rejected
  from public.unit_reports where status = 'approved' group by election, lga
), v as (
  select r.election, r.lga, e.key, sum(e.value::bigint) as total
  from public.unit_reports r, jsonb_each_text(r.votes) e where r.status = 'approved' group by r.election, r.lga, e.key
)
select b.election, b.lga, b.units, b.registered, b.accredited, b.rejected,
  coalesce((select jsonb_object_agg(v.key, v.total) from v where v.election = b.election and v.lga = b.lga), '{}'::jsonb) as votes
from base b;
revoke all on public.unit_totals from anon, authenticated;
grant select on public.unit_totals to authenticated;

-- Candidate photos: a public bucket (campaign photos are public), written only by the server.
alter table public.candidates add column photo_path text;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('candidate-photos', 'candidate-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
