# QuickWork — Supabase Setup

One account does everything: post jobs and apply for jobs.

---

## 1. Create a Supabase project

Go to [supabase.com](https://supabase.com), create a new project, and wait for it to provision.

---

## 2. Run the schema

Open **SQL Editor** in your Supabase dashboard, paste the entire contents of `supabase/schema.sql`, and click **Run**.

This creates:
- `profiles` table — one row per user, auto-created on sign-up
- `jobs` table — job listings posted by users
- `applications` table — applications submitted by users
- DB triggers — auto-create a profile row when a user signs up, sync email changes
- Indexes — fast queries on open jobs and applications
- Row-level security — users can only read/write their own data

> **Only run this once.** Running it again on the same project will error on duplicate objects.

If you have already run an older version of the schema (with `role` / `employer_id`), run `supabase/migrations/003_simplify_single_role.sql` instead to migrate in place.

---

## 3. Add your credentials to `supabase-config.js`

In your Supabase project go to **Project Settings → API** and copy:
- **Project URL**
- **Project API key** (the `anon` / `public` key — NOT the `service_role` key)

Paste them into `supabase-config.js`:

```js
window.QUICKWORK_SUPABASE = {
  url: 'https://YOUR-PROJECT.supabase.co',
  anonKey: 'YOUR-ANON-KEY'
};
```

These are safe to put in a frontend file — they are public identifiers, not secrets. Never use the `service_role` key here.

---

## 4. Configure Auth settings in Supabase

Go to **Authentication → URL Configuration** and set:

- **Site URL** — the address you serve the app from (e.g. `http://localhost:8000`)
- **Redirect URLs** — same address

For email sign-up, make sure **Email** provider is enabled under **Authentication → Providers**.

---

## 5. Serve the app

Open a terminal in this folder and run:

```
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

> You must serve over HTTP (not `file://`) — Supabase Auth redirects won't work from a local file.

---

## 6. Test it

1. Click **Log in** → **Create account**, fill in your name, email, and password.
2. Check your email for a confirmation link and click it.
3. Sign back in — you should land on the jobs page, fully unlocked.
4. Post a job using the **Post a job** button.
5. Sign out, create a second account, and apply for the job you just posted.
6. Sign back into the first account — the application should appear in **My account → Jobs you've applied to**.

---

## Notes

- **Password reset** — not yet wired up in the UI. Users can reset via Supabase's built-in email flow if you enable it under Authentication settings.
- **Payments** — not implemented. Do not collect card details in this static site.
- **Email notifications** — not implemented. Requires Supabase Edge Functions or a third-party email service (e.g. Resend).
