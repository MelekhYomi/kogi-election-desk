-- Field agents sign in from their phones and report from a polling unit or an LGA.
-- Run this on its own, before 011: Postgres needs the new role saved before other scripts use it.
alter type public.app_role add value if not exists 'field';
