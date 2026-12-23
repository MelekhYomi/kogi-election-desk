-- Election timetable for the public home page. The admin edits it under Admin > Settings.
-- Dates from INEC's revised timetable (February 2026, under the Electoral Act 2026). Check INEC's site before relying on them.
create table public.timetable (
  id bigint generated always as identity primary key,
  title text not null check (length(title) between 2 and 120),
  day date not null,
  note text not null default '' check (length(note) <= 200),
  is_poll boolean not null default false,   -- polling days get the countdown
  updated_at timestamptz not null default now()
);
alter table public.timetable enable row level security;
revoke all on public.timetable from anon, authenticated;
grant select on public.timetable to anon, authenticated;
create policy "anyone reads the timetable" on public.timetable for select to anon, authenticated using (true);

insert into public.timetable (title, day, note, is_poll) values
  ('Campaigns open: Presidential and National Assembly', '2026-08-19', '', false),
  ('Campaigns open: State House of Assembly', '2026-09-09', '', false),
  ('Campaigns close: Presidential and National Assembly', '2027-01-14', 'Campaigns end 24 hours before polls open', false),
  ('Presidential, Senate and House of Reps elections', '2027-01-16', 'Kogi: 21 LGAs, 3 senatorial districts, 9 federal constituencies', true),
  ('Campaigns close: State House of Assembly', '2027-02-04', '', false),
  ('State House of Assembly elections', '2027-02-06', 'Kogi: 25 state constituencies. Kogi''s governorship election is off-cycle', true);
