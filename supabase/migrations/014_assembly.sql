-- State House of Assembly: 25 seats. 21 LGAs are one seat each; Ankpa, Dekina, Lokoja and Okene are two seats each.
-- Hidden until the admin switches it on (app_settings.state_assembly).

-- For the four split LGAs, which seat (1 or 2) each ward belongs to. Set by the admin under Settings.
create table public.assembly_wards (
  lga text not null check (lga in ('Ankpa', 'Dekina', 'Lokoja', 'Okene')),
  ward int not null check (ward between 1 and 30),
  part smallint not null check (part in (1, 2)),
  primary key (lga, ward)
);
alter table public.assembly_wards enable row level security;
revoke all on public.assembly_wards from anon, authenticated;
grant select on public.assembly_wards to authenticated;
create policy "active users read assembly wards" on public.assembly_wards for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.active));

-- LGA totals for a split LGA are entered per seat: part 1 or 2 (0 everywhere else).
alter table public.reports add column part smallint not null default 0 check (part between 0 and 2);

create function public.is_split(p_lga text) returns boolean language sql immutable as $$
  select p_lga in ('Ankpa', 'Dekina', 'Lokoja', 'Okene')
$$;

-- No assembly entries while the switch is off, whichever way they come in.
create function public.assembly_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.election = 'assembly' and not coalesce((select state_assembly from public.app_settings), false) then
    raise exception 'ASSEMBLY_OFF';
  end if;
  return new;
end $$;
create trigger assembly_guard before insert on public.reports for each row execute function public.assembly_guard();
create trigger assembly_guard before insert on public.unit_reports for each row execute function public.assembly_guard();

drop function public.submit_report(public.election, text, int, int, int, jsonb, text, text, text, text);
create function public.submit_report(
  p_election public.election, p_lga text, p_registered int, p_accredited int, p_rejected int,
  p_votes jsonb, p_field_agent text, p_channel text, p_sheet_path text, p_message text, p_part int default 0
) returns bigint language plpgsql security definer set search_path = '' as $$
declare total bigint; new_id bigint;
begin
  if coalesce(public.my_role() not in ('agent','admin'), true) then raise exception 'NOT_ALLOWED'; end if;
  if p_lga is null or p_registered is null or p_accredited is null or p_rejected is null
     or coalesce(btrim(p_field_agent), '') = '' or jsonb_typeof(p_votes) is distinct from 'object' then
    raise exception 'MISSING';
  end if;
  if p_election = 'assembly' and public.is_split(p_lga) then
    if coalesce(p_part, 0) not in (1, 2) then raise exception 'NO_SEAT'; end if;
  elsif coalesce(p_part, 0) <> 0 then
    raise exception 'NO_SEAT';
  end if;
  perform public.check_votes(p_votes);
  select coalesce(sum(value::bigint), 0) into total from jsonb_each_text(p_votes);
  if p_accredited > p_registered then raise exception 'OVER_REGISTERED'; end if;
  if total + p_rejected > p_accredited then raise exception 'OVER_ACCREDITED'; end if;
  if p_sheet_path is not null and p_sheet_path not like auth.uid()::text || '/%' then raise exception 'BAD_PHOTO'; end if;
  perform pg_advisory_xact_lock(hashtext(p_election::text || p_lga || '/' || coalesce(p_part, 0)));
  if exists (select 1 from public.reports r where r.election = p_election and r.lga = p_lga
             and r.part = coalesce(p_part, 0) and r.status <> 'returned') then
    raise exception 'DUPLICATE';
  end if;
  insert into public.reports (election, lga, ward, part, registered, accredited, rejected, votes,
                              field_agent, channel, sheet_path, message, entered_by)
  values (p_election, p_lga, 0, coalesce(p_part, 0), p_registered, p_accredited, p_rejected, p_votes,
          btrim(p_field_agent), p_channel, p_sheet_path, nullif(left(btrim(p_message), 4000), ''), auth.uid())
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.submit_report from public, anon;
grant execute on function public.submit_report to authenticated;

-- Approved assembly polling units added up per seat. Part 0 in a split LGA means the ward is not yet assigned to a seat.
create view public.unit_seat_totals with (security_invoker = true) as
with u as (
  select r.*, case when public.is_split(r.lga) then coalesce(w.part, 0) else 0 end as part
  from public.unit_reports r left join public.assembly_wards w on w.lga = r.lga and w.ward = r.ward
  where r.status = 'approved' and r.election = 'assembly'
), base as (
  select lga, part, count(*)::int as units, sum(registered)::bigint as registered,
         sum(accredited)::bigint as accredited, sum(rejected)::bigint as rejected
  from u group by lga, part
), v as (
  select u.lga, u.part, e.key, sum(e.value::bigint) as total from u, jsonb_each_text(u.votes) e group by u.lga, u.part, e.key
)
select b.lga, b.part, b.units, b.registered, b.accredited, b.rejected,
  coalesce((select jsonb_object_agg(v.key, v.total) from v where v.lga = b.lga and v.part = b.part), '{}'::jsonb) as votes
from base b;
revoke all on public.unit_seat_totals from anon, authenticated;
grant select on public.unit_seat_totals to authenticated;
