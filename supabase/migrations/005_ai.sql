-- AI output is stored so that viewing it costs nothing. Only the server writes these (service key).
create table public.ai_checks (
  report_id bigint primary key references public.reports on delete cascade,
  readable boolean not null,
  differences text[] not null,
  notes text not null default '',
  checked_at timestamptz not null default now()
);
create table public.briefings (
  election public.election primary key,
  body text not null,
  written_at timestamptz not null default now()
);
alter table public.ai_checks enable row level security;
alter table public.briefings enable row level security;
revoke all on public.ai_checks, public.briefings from anon, authenticated;
grant select on public.ai_checks, public.briefings to authenticated;
create policy "supervisors read checks" on public.ai_checks for select to authenticated
  using (public.my_role() in ('supervisor','admin'));
create policy "viewers read briefings" on public.briefings for select to authenticated
  using (public.my_role() in ('client','supervisor','admin'));
