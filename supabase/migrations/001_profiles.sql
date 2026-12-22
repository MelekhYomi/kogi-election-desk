create type public.app_role as enum ('admin','supervisor','agent','client');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  role public.app_role not null default 'client',
  active boolean not null default false,  -- nobody gets access until an admin grants it
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and active)
$$;

alter table public.profiles enable row level security;
-- Read-only from the browser. All changes go through the server with the service key.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
create policy "read own, admin reads all" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
