-- Migration 002: Employer job management (close/reopen/delete)
-- Run this in the Supabase SQL Editor on existing projects.
-- New projects: already included in schema.sql — do not run twice.

-- Grant DELETE on jobs to authenticated users (RLS policy below restricts to owners)
grant delete on public.jobs to authenticated;

-- Allow employers to delete their own jobs
create policy "Employers can delete their own jobs"
  on public.jobs for delete to authenticated
  using (
    employer_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'employer'
    )
  );
