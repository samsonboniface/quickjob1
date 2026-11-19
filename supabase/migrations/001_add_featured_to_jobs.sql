-- Migration 001: Add featured column to jobs table
-- Run this in the Supabase SQL Editor on existing projects.
-- New projects: this is already included in schema.sql — do not run twice.

alter table public.jobs
  add column if not exists featured boolean not null default false;

create index if not exists jobs_featured_idx
  on public.jobs (created_at desc)
  where status = 'open' and featured = true;

-- Allow employers to set featured on their own jobs
-- (the existing UPDATE policy already covers this column)
-- No additional RLS change needed.
