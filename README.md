# Kogi Election Desk

Unofficial election results desk (Next.js + Supabase). Invite-only logins with four roles: admin, supervisor, server room agent, client.

The earlier sample-data prototype is at `/demo.html`.

## Setup

1. Create a project at supabase.com.
2. SQL Editor: run `supabase/migrations/001_profiles.sql`, then `002_reports.sql`, `003_approvals.sql` and `004_irev.sql`.
3. Authentication settings: turn **off** "Allow new users to sign up".
4. Authentication > Users > Add user: create your own account (auto-confirm it).
5. SQL Editor: put your email in `supabase/make-first-admin.sql` and run it.
6. Vercel > Project > Settings > Environment Variables: add the three names in `.env.example`
   (values are in Supabase under project API settings; the anon key may be called "publishable"
   and the service role key "secret").
7. Redeploy. Sign in and add the parties and other users from the Users screen.

Never commit the service role key or paste it into a chat.
