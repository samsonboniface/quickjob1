-- QuickWork schema (simplified single-role)
-- Every user can both post jobs and apply for jobs.
-- Run this in the Supabase SQL Editor for a fresh project.

-- ── Tables ────────────────────────────────────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 1 and 100),
  email text not null,
  created_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null references public.profiles (id) on delete cascade,
  company_name text not null,   -- set to the poster's full_name at insert time
  title text not null check (char_length(trim(title)) between 1 and 70),
  category text not null check (category in ('Hospitality', 'Retail', 'Events', 'Delivery', 'Other')),
  location text not null check (char_length(trim(location)) between 1 and 70),
  schedule text not null check (char_length(trim(schedule)) between 1 and 70),
  pay text not null check (char_length(trim(pay)) between 1 and 40),
  description text not null check (char_length(trim(description)) between 1 and 280),
  status text not null default 'open' check (status in ('open', 'closed')),
  featured boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  worker_id uuid not null references public.profiles (id) on delete cascade,
  applicant_name text not null check (char_length(trim(applicant_name)) between 1 and 100),
  phone text not null check (char_length(trim(phone)) between 1 and 30),
  applicant_email text not null check (char_length(trim(applicant_email)) between 3 and 254),
  message text not null default '' check (char_length(message) <= 400),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (job_id, worker_id)
);

-- ── Indexes ───────────────────────────────────────────────────────────────────

create index jobs_open_created_at_idx on public.jobs (created_at desc) where status = 'open';
create index jobs_featured_idx on public.jobs (created_at desc) where status = 'open' and featured = true;
create index jobs_poster_id_idx on public.jobs (poster_id);
create index applications_job_id_idx on public.applications (job_id);
create index applications_worker_id_idx on public.applications (worker_id);

-- ── Auth trigger: auto-create profile on sign-up ─────────────────────────────

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
begin
  if char_length(requested_name) = 0 then
    requested_name := 'QuickWork User';
  end if;
  if char_length(requested_name) > 100 then
    requested_name := left(requested_name, 100);
  end if;

  insert into public.profiles (id, full_name, email)
  values (new.id, requested_name, new.email)
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── Email sync trigger ────────────────────────────────────────────────────────

create function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute procedure public.sync_profile_email();

-- ── Row-Level Security ────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.applications enable row level security;

-- Profiles
create policy "Users can view their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "Users can insert their own profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using  (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Jobs
create policy "Open jobs are visible to all; posters see their own"
  on public.jobs for select to anon, authenticated
  using (status = 'open' or poster_id = (select auth.uid()));

create policy "Authenticated users can post jobs"
  on public.jobs for insert to authenticated
  with check (
    poster_id = (select auth.uid())
    and status = 'open'
  );

create policy "Posters can update their own jobs"
  on public.jobs for update to authenticated
  using  (poster_id = (select auth.uid()))
  with check (poster_id = (select auth.uid()));

create policy "Posters can delete their own jobs"
  on public.jobs for delete to authenticated
  using (poster_id = (select auth.uid()));

-- Applications
create policy "Applicants and posters can view applications"
  on public.applications for select to authenticated
  using (
    worker_id = (select auth.uid())
    or exists (
      select 1 from public.jobs j
      where j.id = applications.job_id
        and j.poster_id = (select auth.uid())
    )
  );

create policy "Authenticated users can apply to open jobs"
  on public.applications for insert to authenticated
  with check (
    worker_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.jobs j
      where j.id = applications.job_id
        and j.status = 'open'
        and j.poster_id <> (select auth.uid())
    )
  );

create policy "Posters can update application status"
  on public.applications for update to authenticated
  using (
    exists (
      select 1 from public.jobs j
      where j.id = applications.job_id
        and j.poster_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.jobs j
      where j.id = applications.job_id
        and j.poster_id = (select auth.uid())
    )
  );

-- ── Grants ────────────────────────────────────────────────────────────────────

grant select on public.jobs to anon, authenticated;
grant insert, update, delete on public.jobs to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, email) on public.profiles to authenticated;
grant select, insert on public.applications to authenticated;
grant update (status) on public.applications to authenticated;
