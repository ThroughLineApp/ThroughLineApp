-- Store the bill voted on by each imported roll call.
--
-- The vote refresh catch-up tags bills that were imported earlier but are not
-- in bill_issue_tags. Reading one throughline_events row per roll by source_url
-- scans a large index each time, and a fixed event window misses older rolls.
-- Keeping the bill on roll_call_imports lets the catch-up read one small table.
--
-- Existing rows are filled separately, one vote date at a time.
-- Safe to run twice.

alter table public.roll_call_imports
  add column if not exists bill_id text,
  add column if not exists bill_link text,
  add column if not exists bill_name text;
