-- Admin settings: party names, priority LGAs and the AI provider. Run after 001 to 006.

-- Parties get a full name, and the list starts with INEC's registered parties
-- (inecnigeria.org, December 2026). The admin hides any party that is not on the ballot.
alter table public.parties add column name text not null default '';
insert into public.parties (code, name) values
  ('A', 'Accord'), ('AA', 'Action Alliance'), ('ADP', 'Action Democratic Party'),
  ('APP', 'Action Peoples Party'), ('AAC', 'African Action Congress'), ('ADC', 'African Democratic Congress'),
  ('APC', 'All Progressives Congress'), ('APGA', 'All Progressives Grand Alliance'), ('APM', 'Allied Peoples Movement'),
  ('BP', 'Boot Party'), ('DLA', 'Democratic Leadership Alliance'), ('LP', 'Labour Party'),
  ('NDP', 'National Democratic Party'), ('NRM', 'National Rescue Movement'), ('NNPP', 'New Nigeria Peoples Party'),
  ('NDC', 'Nigeria Democratic Congress'), ('PDP', 'Peoples Democratic Party'), ('PRP', 'Peoples Redemption Party'),
  ('SDP', 'Social Democratic Party'), ('YPP', 'Young Progressives Party'), ('YP', 'Youth Party'),
  ('ZLP', 'Zenith Labour Party')
on conflict (code) do update set name = excluded.name where public.parties.name = '';

-- LGAs whose field totals are checked against IReV. Empty means all of them.
create table public.priority_lgas (lga text primary key);
alter table public.priority_lgas enable row level security;
revoke all on public.priority_lgas from anon, authenticated;
grant select on public.priority_lgas to authenticated;
create policy "active users read priority" on public.priority_lgas for select to authenticated
  using (public.my_role() is not null);

-- AI provider and keys. Only the server (service role key) can read or change this table:
-- no browser, not even an admin's, ever receives a key.
create table public.ai_settings (
  id boolean primary key default true check (id),   -- a single row
  provider text not null default 'gemini' check (provider in ('gemini', 'anthropic')),
  gemini_key text not null default '',
  gemini_model text not null default '',
  anthropic_key text not null default '',
  anthropic_model text not null default '',
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
insert into public.ai_settings default values;
alter table public.ai_settings enable row level security;
revoke all on public.ai_settings from anon, authenticated;
