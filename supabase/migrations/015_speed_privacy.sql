-- Speed: indexes for the queries the screens run most often.
create index if not exists unit_reports_flags on public.unit_reports (status, gps_check) where status = 'pending';
create index if not exists unit_reports_by_ward on public.unit_reports (election, lga, ward) where status = 'approved';
create index if not exists unit_report_events_by_report on public.unit_report_events (report_id);
create index if not exists report_events_by_report on public.report_events (report_id);
create index if not exists candidates_by_election on public.candidates (election);
create index if not exists reports_by_agent on public.reports (entered_by, id desc);

-- Privacy (NDPA 2023): a record of each clean-up of photos and locations, kept for accountability.
create table public.privacy_log (
  id bigint generated always as identity primary key,
  action text not null,
  before_day date not null,
  photos int not null default 0,
  locations int not null default 0,
  by_user uuid not null references public.profiles (id),
  at timestamptz not null default now()
);
alter table public.privacy_log enable row level security;
revoke all on public.privacy_log from anon, authenticated;
grant select on public.privacy_log to authenticated;
create policy "admins read privacy log" on public.privacy_log for select to authenticated using (public.my_role() = 'admin');
