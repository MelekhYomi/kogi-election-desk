-- Supervisors need the names of the people whose entries they review.
create policy "supervisors read profiles" on public.profiles for select to authenticated
  using (public.my_role() = 'supervisor');

-- Permanent record of every decision.
create table public.report_events (
  id bigint generated always as identity primary key,
  report_id bigint not null references public.reports,
  action public.report_status not null,
  reason text,
  by_user uuid not null references public.profiles (id),
  at timestamptz not null default now()
);
alter table public.report_events enable row level security;
revoke all on public.report_events from anon, authenticated;
grant select on public.report_events to authenticated;
create policy "supervisors read events" on public.report_events for select to authenticated
  using (public.my_role() in ('supervisor','admin'));

-- Approve or return. p_from is the status the reviewer saw, so a stale screen cannot overwrite.
create function public.review_report(
  p_id bigint, p_from public.report_status, p_to public.report_status, p_reason text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports; why text := nullif(btrim(p_reason), '');
begin
  if coalesce(public.my_role() not in ('supervisor','admin'), true) then raise exception 'NOT_ALLOWED'; end if;
  select * into r from public.reports where id = p_id for update;
  if not found or r.status is distinct from p_from then raise exception 'CHANGED'; end if;
  if not coalesce((p_from = 'pending' and p_to in ('approved','returned'))
               or (p_from = 'approved' and p_to = 'returned'), false) then raise exception 'BAD_MOVE'; end if;
  if p_to = 'approved' and r.entered_by = auth.uid() then raise exception 'OWN_ENTRY'; end if;
  if p_to = 'returned' and why is null then raise exception 'NO_REASON'; end if;
  update public.reports set status = p_to, return_reason = case when p_to = 'returned' then why end,
    reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  insert into public.report_events (report_id, action, reason, by_user) values (p_id, p_to, why, auth.uid());
end $$;
revoke execute on function public.review_report from public, anon;
grant execute on function public.review_report to authenticated;
