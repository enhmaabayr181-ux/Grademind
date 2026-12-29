-- GradeMind: immutable, private history of saved anonymous grade analyses.
-- Existing gm_assessments remains the current working copy.
create schema if not exists gm_internal;
revoke all on schema gm_internal from public, anon, authenticated;

create table if not exists public.gm_assessment_archive (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  saved_at timestamptz not null default clock_timestamp(),
  class_name text not null default '',
  subject text not null default '',
  assessment text not null default '',
  student_count integer not null check (student_count >= 0),
  payload jsonb not null
);
create index if not exists gm_assessment_archive_owner_date
  on public.gm_assessment_archive (user_id, saved_at desc, id);
alter table public.gm_assessment_archive enable row level security;
revoke all on public.gm_assessment_archive from public, anon, authenticated;
grant select on public.gm_assessment_archive to authenticated;
create policy gm_archive_read_own on public.gm_assessment_archive
  for select to authenticated using (user_id = (select auth.uid()));

-- Trigger writes a snapshot in the same transaction as a successful save.
-- Private, non-API schema; no direct execute privilege for client roles.
create or replace function gm_internal.snapshot_assessment()
returns trigger
language plpgsql security definer set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    if old.payload is not distinct from new.payload then return new; end if;
  end if;
  if coalesce(jsonb_typeof(new.payload->'records'), '') <> 'array' then return new; end if;
  if jsonb_array_length(new.payload->'records') = 0 then return new; end if;
  insert into public.gm_assessment_archive(user_id, class_name, subject, assessment, student_count, payload)
  values (new.user_id, coalesce(new.payload->>'className',''), coalesce(new.payload->>'subject',''),
    coalesce(new.payload->>'assessment',''), jsonb_array_length(new.payload->'records'), new.payload);
  return new;
end;
$fn$;
revoke all on function gm_internal.snapshot_assessment() from public, anon, authenticated;
create trigger gm_assessment_archive_snapshot
after insert or update of payload on public.gm_assessments
for each row execute function gm_internal.snapshot_assessment();

-- Preserve each existing valid working copy as the initial archived snapshot.
insert into public.gm_assessment_archive(user_id,class_name,subject,assessment,student_count,payload)
select a.user_id,coalesce(a.payload->>'className',''),coalesce(a.payload->>'subject',''),
  coalesce(a.payload->>'assessment',''),
  case when jsonb_typeof(a.payload->'records')='array' then jsonb_array_length(a.payload->'records') else 0 end,
  a.payload
from public.gm_assessments a
where case when jsonb_typeof(a.payload->'records')='array' then jsonb_array_length(a.payload->'records') > 0 else false end
and not exists(select 1 from public.gm_assessment_archive h where h.user_id=a.user_id and h.payload=a.payload);
