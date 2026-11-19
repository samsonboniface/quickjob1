-- Migration 004: Add contact fields to applications
-- Run this in the Supabase SQL Editor if you already ran the old schema.
-- New projects: use schema.sql directly — do not run this.

alter table public.applications
  add column if not exists applicant_name  text not null default '' check (char_length(trim(applicant_name))  between 1 and 100),
  add column if not exists phone           text not null default '' check (char_length(trim(phone))           between 1 and 30),
  add column if not exists applicant_email text not null default '' check (char_length(trim(applicant_email)) between 3 and 254);

-- Remove the temporary defaults now that the columns exist
alter table public.applications
  alter column applicant_name  drop default,
  alter column phone           drop default,
  alter column applicant_email drop default;
