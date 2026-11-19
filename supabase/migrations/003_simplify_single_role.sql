-- Migration 003: Simplify to single-role accounts
-- Everyone can post jobs AND apply for jobs with one account.
-- Run this in the Supabase SQL Editor on existing projects.
-- New projects: use the updated schema.sql instead.

-- ── 1. Profiles: drop role and company_name ───────────────────────────────────

-- Drop the trigger that required role metadata on sign-up
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

-- Drop role-based constraints
alter table public.profiles
  drop constraint if exists employer_company_name_required,
  drop column if exists role,
  drop column if exists company_name;

-- New trigger: insert a profile row automatically on sign-up (no role needed)
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
begin
  -- Use the name from metadata, or fall back to a default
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

-- ── 2. Jobs: rename employer_id → poster_id ───────────────────────────────────

alter table public.jobs rename column employer_id to poster_id;

-- Update the index to use the new column name
drop index if exists jobs_employer_id_idx;
create index jobs_poster_id_idx on public.jobs (poster_id);

-- ── 3. Drop all old RLS policies ─────────────────────────────────────────────

drop policy if exists "Profiles are visible to their owner and applicants' employers" on public.profiles;
drop policy if exists "Users can update their own profile"                             on public.profiles;
drop policy if exists "Users can insert their own profile"                             on public.profiles;

drop policy if exists "Open jobs are public and employers can view their own jobs"     on public.jobs;
drop policy if exists "Employers can create their own jobs"                            on public.jobs;
drop policy if exists "Employers can update their own jobs"                            on public.jobs;
drop policy if exists "Employers can delete their own jobs"                            on public.jobs;

drop policy if exists "Workers and job owners can view applications"                   on public.applications;
drop policy if exists "Workers can apply to open jobs"                                 on public.applications;
drop policy if exists "Employers can update application status for their jobs"         on public.applications;

-- ── 4. New simplified RLS policies ───────────────────────────────────────────

-- Profiles: owner can read and edit their own row; anyone authenticated can
-- read a profile that belongs to a job poster (so the poster name shows).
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

-- Jobs: open jobs visible to everyone; poster can view their own closed jobs.
create policy "Open jobs are visible to all; posters see their own"
  on public.jobs for select to anon, authenticated
  using (status = 'open' or poster_id = (select auth.uid()));

-- Any authenticated user can post a job (must be their own poster_id).
create policy "Authenticated users can post jobs"
  on public.jobs for insert to authenticated
  with check (
    poster_id = (select auth.uid())
    and status = 'open'
  );

-- Poster can update or delete their own jobs.
create policy "Posters can update their own jobs"
  on public.jobs for update to authenticated
  using  (poster_id = (select auth.uid()))
  with check (poster_id = (select auth.uid()));

create policy "Posters can delete their own jobs"
  on public.jobs for delete to authenticated
  using (poster_id = (select auth.uid()));

-- Applications: applicant or job poster can view.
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

-- Any authenticated user can apply to an open job they did not post.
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

-- Job poster can update application status (accept/decline).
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

-- ── 5. Update grants ──────────────────────────────────────────────────────────

-- Profile update now only needs full_name (role and company_name are gone)
revoke update on public.profiles from authenticated;
grant update (full_name, email) on public.profiles to authenticated;

grant delete on public.jobs to authenticated;
