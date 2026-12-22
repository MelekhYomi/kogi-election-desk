create type public.election as enum ('president','senate','reps');
create type public.report_status as enum ('pending','approved','returned');

create table public.parties (
  code text primary key check (code ~ '^[A-Z0-9]{1,8}$'),
  active boolean not null default true
);

create table public.reports (
  id bigint generated always as identity primary key,
  election public.election not null,
  lga text not null,
  ward int not null check (ward >= 0),          -- 0 = total for the whole LGA
  registered int not null check (registered >= 0),
  accredited int not null check (accredited >= 0),
  rejected int not null check (rejected >= 0),
  votes jsonb not null,                          -- {"CODE": count}
  field_agent text not null,
  channel text not null check (channel in ('phone','chat')),
  sheet_path text,
  status public.report_status not null default 'pending',
  return_reason text,
  entered_by uuid not null references public.profiles (id),
  entered_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz
);

create function public.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and active
$$;

alter table public.parties enable row level security;
alter table public.reports enable row level security;
revoke all on public.parties, public.reports from anon, authenticated;
grant select on public.parties, public.reports to authenticated;
create policy "active users read parties" on public.parties for select to authenticated
  using (public.my_role() is not null);
-- Agents see their own entries, supervisors and admins see all, clients see approved only.
create policy "read reports by role" on public.reports for select to authenticated using (
  public.my_role() in ('supervisor','admin')
  or (public.my_role() = 'agent' and entered_by = auth.uid())
  or (public.my_role() = 'client' and status = 'approved'));

-- The only way to add a report. All checks happen here, in one transaction.
create function public.submit_report(
  p_election public.election, p_lga text, p_ward int, p_registered int, p_accredited int,
  p_rejected int, p_votes jsonb, p_field_agent text, p_channel text, p_sheet_path text
) returns bigint language plpgsql security definer set search_path = '' as $$
declare total bigint; new_id bigint;
begin
  if coalesce(public.my_role() not in ('agent','admin'), true) then raise exception 'NOT_ALLOWED'; end if;
  if p_lga is null or p_ward is null or p_registered is null or p_accredited is null or p_rejected is null
     or coalesce(btrim(p_field_agent), '') = '' or jsonb_typeof(p_votes) is distinct from 'object' then
    raise exception 'MISSING';
  end if;
  if exists (select 1 from jsonb_each(p_votes) v
             where jsonb_typeof(v.value) <> 'number' or v.value::text !~ '^[0-9]{1,9}$')
     or (select array_agg(k order by k) from jsonb_object_keys(p_votes) k)
        is distinct from (select array_agg(code order by code) from public.parties where active) then
    raise exception 'BAD_VOTES';
  end if;
  select coalesce(sum(value::bigint), 0) into total from jsonb_each_text(p_votes);
  if p_accredited > p_registered then raise exception 'OVER_REGISTERED'; end if;
  if total + p_rejected > p_accredited then raise exception 'OVER_ACCREDITED'; end if;
  if p_sheet_path is not null and p_sheet_path not like auth.uid()::text || '/%' then raise exception 'BAD_PHOTO'; end if;
  -- Serialise entries per election and LGA so two agents cannot both slip in.
  perform pg_advisory_xact_lock(hashtext(p_election::text || p_lga));
  if exists (select 1 from public.reports r where r.election = p_election and r.lga = p_lga
             and r.status <> 'returned' and (r.ward = p_ward or r.ward = 0 or p_ward = 0)) then
    raise exception 'DUPLICATE';
  end if;
  insert into public.reports (election, lga, ward, registered, accredited, rejected, votes,
                              field_agent, channel, sheet_path, entered_by)
  values (p_election, p_lga, p_ward, p_registered, p_accredited, p_rejected, p_votes,
          btrim(p_field_agent), p_channel, p_sheet_path, auth.uid())
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.submit_report from public, anon;
grant execute on function public.submit_report to authenticated;

-- Result sheet photos: private, agents upload into their own folder, no overwriting.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sheets', 'sheets', false, 5242880, array['image/jpeg','image/png','image/webp']);
create policy "upload own sheet" on storage.objects for insert to authenticated with check (
  bucket_id = 'sheets' and public.my_role() in ('agent','admin')
  and (storage.foldername(name))[1] = auth.uid()::text);
create policy "view sheets" on storage.objects for select to authenticated using (
  bucket_id = 'sheets' and (public.my_role() in ('supervisor','admin')
  or (storage.foldername(name))[1] = auth.uid()::text));
