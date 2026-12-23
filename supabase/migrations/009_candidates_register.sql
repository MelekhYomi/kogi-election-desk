-- Candidate names per race, and INEC's register of voters per LGA. Run after 008.

-- One candidate per party per contest. The contest is "Kogi State" for President,
-- a senatorial district for the Senate, a federal constituency for the House of Reps.
create table public.candidates (
  election public.election not null,
  contest text not null check (btrim(contest) <> ''),
  party text not null references public.parties (code) on update cascade on delete cascade,
  name text not null check (btrim(name) <> ''),
  updated_at timestamptz not null default now(),
  primary key (election, contest, party)
);
alter table public.candidates enable row level security;
revoke all on public.candidates from anon, authenticated;
grant select on public.candidates to authenticated;
create policy "active users read candidates" on public.candidates for select to authenticated
  using (public.my_role() is not null);

-- Registered voters per LGA, as published by INEC, with where the figure came from.
-- Entry forms and approvals compare each report against it.
create table public.lga_register (
  lga text primary key,
  registered int not null check (registered between 1 and 5000000),
  source text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.lga_register enable row level security;
revoke all on public.lga_register from anon, authenticated;
grant select on public.lga_register to authenticated;
create policy "active users read register" on public.lga_register for select to authenticated
  using (public.my_role() is not null);

