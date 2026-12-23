# Kogi Election Desk

Unofficial election results desk (Next.js + Supabase). Invite-only logins with five roles: admin, supervisor, server room agent, field agent, client.

The home page (`/`) is public: the election timetable with a countdown to the next polling day, and a sign-in button.
Results stay behind sign-in. The situation room (`/situation`) is a one-screen live view for a wall TV.

The earlier sample-data prototype is at `/demo.html`.

## Setup

1. Create a project at supabase.com.
2. SQL Editor: run `supabase/migrations/001_profiles.sql`, then `002_reports.sql`, `003_approvals.sql`, `004_irev.sql`, `005_ai.sql`, `006_lga_and_media.sql`, `007_admin_settings.sql`, `008_accounts.sql`, `009_candidates_register.sql` and `010_field_role.sql`.
   Run `010_field_role.sql` **on its own** (Postgres needs the new role saved before it is used), then `011_unit_reports.sql` and `012_timetable.sql`.
   Then `013_assembly_enum.sql` **on its own**, then `014_assembly.sql` (State House of Assembly; it stays hidden until switched on in Settings).
3. Authentication settings: turn **off** "Allow new users to sign up".
4. Authentication > Users > Add user: create your own account (auto-confirm it).
5. SQL Editor: put your email, name and phone in `supabase/make-first-admin.sql` and run it.
6. Vercel > Project > Settings > Environment Variables: add the three names in `.env.example`
   (values are in Supabase under project API settings; the anon key may be called "publishable"
   and the service role key "secret").
7. Redeploy. Sign in, then under Admin:
   - **Users**: add each person with first name, surname, phone and email. Their first password is
     `@FirstName!Surname` (e.g. `@Abayomi!Dele`), and they must choose their own when they first sign in.
     "Forgot password?" on the sign-in page alerts the admins, who call the person and press Reset password.
   - **Parties**: INEC's 22 registered parties are pre-filled. Hide those not on the ballot, edit names, add, import or delete.
   - **Candidates**: type each party's candidate for President, each Senate district and each Reps constituency.
   - **Settings**: set the reporting rules (polling units, LGA totals or both; GPS off, record or require; sheet photo
     optional or required; candidate names and photos on or off), choose priority LGAs for IReV checks, enter INEC's
     registered voters per LGA, upload the polling unit GPS points and voters (CSV), edit the election timetable, and set the AI provider and key.
   - **Field agents**: give them the Field agent role and assign their LGA, ward or polling unit. They sign in on their
     phones at /field, take the result-sheet photo, share their location and send the unit's figures. The location is
     checked in the database against the unit's GPS point and flagged if it is far away or outside Kogi.

## AI features (optional)

Set the provider and key on Admin > Settings, and press Test. Keys saved there stay on the server and are never shown again.
Vercel variables still work as a fallback (`GEMINI_API_KEY`, or `ANTHROPIC_API_KEY` with `AI_PROVIDER=anthropic`).

For trials, create a free key at Google AI Studio. Google may use
free-tier data to improve its products, so use made-up figures only. Before real data, switch to a paid tier.

AI fills the entry form from a field agent's text, photo, voice note or video, reads IReV sheets, checks a report
against what was sent, and writes briefings. A person still confirms every saved figure.

Claude reads images, PDFs and text only; Gemini also takes voice notes and video.

Never commit the service role key or paste it into a chat.

## Kogi reference data

From INEC's polling unit locator (cvr.inecnigeria.org/pu), read 22 December 2026:
21 LGAs, 239 wards (registration areas) and 3,508 polling units.

- `data/kogi-polling-units.csv`: every polling unit with its LGA, ward and code (e.g. 22/01/01/001).
- `data/kogi-polling-units.json` and `lib/wards.ts`: the same, as used by the app.
