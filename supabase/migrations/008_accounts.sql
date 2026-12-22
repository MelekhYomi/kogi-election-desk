-- User details, forced password change and reset requests. Run after 007.
alter table public.profiles
  add column first_name text not null default '',
  add column surname text not null default '',
  add column phone text not null default '',
  add column assignment text not null default '',              -- desk or LGA, optional
  add column must_change_password boolean not null default false,
  add column password_changed_at timestamptz,
  add column reset_requested_at timestamptz;                   -- "forgot password" from the sign-in page

-- Seats each party has won nationwide, as declared by INEC, for the Senate and House of Reps.
-- One row per election, entered by a supervisor or admin with its source.
create table public.seat_totals (
  election public.election primary key check (election in ('senate', 'reps')),
  seats jsonb not null,
  source text not null check (btrim(source) <> ''),
  entered_by uuid not null references public.profiles (id),
  entered_at timestamptz not null default now()
);
alter table public.seat_totals enable row level security;
revoke all on public.seat_totals from anon, authenticated;
grant select on public.seat_totals to authenticated;
create policy "active users read seats" on public.seat_totals for select to authenticated
  using (public.my_role() is not null);
