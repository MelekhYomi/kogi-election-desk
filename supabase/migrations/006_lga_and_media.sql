-- Field agents report LGA totals only, by text, image, audio or video.
alter table public.reports add column message text;   -- the field agent's words, as received
update storage.buckets set file_size_limit = 14680064, allowed_mime_types = array[
  'image/jpeg','image/png','image/webp','application/pdf',
  'audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/flac',
  'video/mp4','video/quicktime','video/webm','video/3gpp'] where id = 'sheets';

drop function public.submit_report(public.election, text, int, int, int, int, jsonb, text, text, text);
create function public.submit_report(
  p_election public.election, p_lga text, p_registered int, p_accredited int, p_rejected int,
  p_votes jsonb, p_field_agent text, p_channel text, p_sheet_path text, p_message text
) returns bigint language plpgsql security definer set search_path = '' as $$
declare total bigint; new_id bigint;
begin
  if coalesce(public.my_role() not in ('agent','admin'), true) then raise exception 'NOT_ALLOWED'; end if;
  if p_lga is null or p_registered is null or p_accredited is null or p_rejected is null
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
  perform pg_advisory_xact_lock(hashtext(p_election::text || p_lga));
  if exists (select 1 from public.reports r where r.election = p_election and r.lga = p_lga and r.status <> 'returned') then
    raise exception 'DUPLICATE';
  end if;
  insert into public.reports (election, lga, ward, registered, accredited, rejected, votes,
                              field_agent, channel, sheet_path, message, entered_by)
  values (p_election, p_lga, 0, p_registered, p_accredited, p_rejected, p_votes,
          btrim(p_field_agent), p_channel, p_sheet_path, nullif(left(btrim(p_message), 4000), ''), auth.uid())
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.submit_report from public, anon;
grant execute on function public.submit_report to authenticated;
