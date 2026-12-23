-- Run this on its own, before 014 (Postgres must save a new enum value before it is used).
alter type public.election add value if not exists 'assembly';
