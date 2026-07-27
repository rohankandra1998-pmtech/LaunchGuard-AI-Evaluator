-- LaunchGuard public workspace schema for a fresh Supabase project.
-- All data is intentionally public and collaborative in this prototype.

create extension if not exists "pgcrypto";
create extension if not exists pg_cron;

create type public.test_case_status as enum ('draft', 'generated', 'reviewed');
create type public.rating_label as enum ('Good', 'Average', 'Bad');
create type public.review_severity as enum ('Low', 'Medium', 'High');
create type public.case_type as enum ('normal', 'edge', 'ambiguous', 'missing_context', 'adversarial', 'tone_sensitive');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  slug text not null unique,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  product_type text not null default '',
  goal text not null default '',
  target_user text not null default '',
  description text,
  variables jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  trashed_at timestamptz
);

create table public.prompt_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  system_prompt text not null,
  model_used text not null default 'gpt-4.1' check (model_used in ('gpt-4.1', 'gpt-5')),
  notes text,
  is_active boolean not null default false,
  source_prompt_version_id uuid references public.prompt_versions(id) on delete set null,
  source_error_analysis_report_id uuid,
  variable_schema jsonb not null default '[]'::jsonb
    constraint prompt_versions_variable_schema_is_array
    check (jsonb_typeof(variable_schema) = 'array'),
  created_at timestamptz not null default now(),
  unique(project_id, version_number)
);

create unique index prompt_versions_one_active_per_project
  on public.prompt_versions(project_id)
  where is_active;

create table public.evaluation_criteria (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  description text not null,
  good_definition text not null,
  average_definition text not null,
  bad_definition text not null,
  category text,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.test_cases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_input text not null,
  case_type public.case_type,
  variable_values jsonb not null default '{}'::jsonb,
  variable_usage jsonb not null default '{}'::jsonb
    constraint test_cases_variable_usage_is_object
    check (jsonb_typeof(variable_usage) = 'object'),
  expected_answer text,
  generated_ai_output text,
  prompt_version_id uuid references public.prompt_versions(id) on delete set null,
  model_used text check (model_used is null or model_used in ('gpt-4.1', 'gpt-5')),
  status public.test_case_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.eval_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  prompt_version_id uuid references public.prompt_versions(id) on delete set null,
  model_used text not null check (model_used in ('gpt-4.1', 'gpt-5')),
  test_case_count integer not null default 0 check (test_case_count >= 0),
  created_at timestamptz not null default now()
);

create table public.generated_outputs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  eval_run_id uuid references public.eval_runs(id) on delete set null,
  test_case_id uuid not null references public.test_cases(id) on delete cascade,
  prompt_version_id uuid references public.prompt_versions(id) on delete set null,
  model_used text not null check (model_used in ('gpt-4.1', 'gpt-5')),
  output_text text not null,
  variable_usage jsonb not null default '{}'::jsonb
    constraint generated_outputs_variable_usage_is_object
    check (jsonb_typeof(variable_usage) = 'object'),
  created_at timestamptz not null default now()
);

create table public.human_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  test_case_id uuid not null references public.test_cases(id) on delete cascade,
  generated_output_id uuid not null references public.generated_outputs(id) on delete cascade,
  failure_category text,
  severity public.review_severity,
  human_notes text,
  reviewed_at timestamptz not null default now(),
  unique(generated_output_id)
);

create table public.human_review_ratings (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.human_reviews(id) on delete cascade,
  criterion_id uuid not null references public.evaluation_criteria(id) on delete cascade,
  rating_label public.rating_label not null,
  rating_score integer not null check (rating_score between 1 and 3),
  unique(review_id, criterion_id)
);

create table public.error_analysis_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  prompt_version_id uuid references public.prompt_versions(id) on delete set null,
  summary jsonb not null,
  is_stale boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.prompt_versions
  add constraint prompt_versions_source_error_analysis_report_id_fkey
  foreign key (source_error_analysis_report_id)
  references public.error_analysis_reports(id)
  on delete set null;

create table public.prompt_proposal_drafts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  source_prompt_version_id uuid not null references public.prompt_versions(id) on delete cascade,
  source_error_analysis_report_id uuid not null references public.error_analysis_reports(id) on delete cascade,
  source_prompt_snapshot jsonb not null
    constraint prompt_proposal_drafts_source_prompt_snapshot_is_object
    check (jsonb_typeof(source_prompt_snapshot) = 'object'),
  source_report_snapshot jsonb not null
    constraint prompt_proposal_drafts_source_report_snapshot_is_object
    check (jsonb_typeof(source_report_snapshot) = 'object'),
  proposal jsonb not null
    constraint prompt_proposal_drafts_proposal_is_object
    check (jsonb_typeof(proposal) = 'object'),
  current_proposed_prompt text not null
    constraint prompt_proposal_drafts_current_prompt_not_blank
    check (length(btrim(current_proposed_prompt)) > 0),
  failed_test_case_count integer not null default 0
    constraint prompt_proposal_drafts_failed_count_nonnegative
    check (failed_test_case_count >= 0),
  is_stale boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint prompt_proposal_drafts_project_source_prompt_key unique (project_id, source_prompt_version_id)
);

create index projects_workspace_updated_idx on public.projects(workspace_id, updated_at desc);
create index projects_workspace_active_updated_idx on public.projects(workspace_id, updated_at desc) where trashed_at is null;
create index projects_workspace_trashed_at_idx on public.projects(workspace_id, trashed_at desc) where trashed_at is not null;
create index projects_trashed_at_idx on public.projects(trashed_at) where trashed_at is not null;
create index prompt_versions_project_created_idx on public.prompt_versions(project_id, created_at desc);
create index prompt_versions_source_prompt_idx on public.prompt_versions(source_prompt_version_id) where source_prompt_version_id is not null;
create index prompt_versions_source_error_report_idx on public.prompt_versions(source_error_analysis_report_id) where source_error_analysis_report_id is not null;
create index evaluation_criteria_project_created_idx on public.evaluation_criteria(project_id, created_at desc);
create index evaluation_criteria_project_sort_order_idx on public.evaluation_criteria(project_id, sort_order, created_at, id);
create index test_cases_project_status_idx on public.test_cases(project_id, status, created_at desc);
create index test_cases_prompt_version_idx on public.test_cases(prompt_version_id) where prompt_version_id is not null;
create index eval_runs_project_created_idx on public.eval_runs(project_id, created_at desc);
create index eval_runs_prompt_version_idx on public.eval_runs(prompt_version_id) where prompt_version_id is not null;
create index generated_outputs_project_created_idx on public.generated_outputs(project_id, created_at desc);
create index generated_outputs_eval_run_idx on public.generated_outputs(eval_run_id) where eval_run_id is not null;
create index generated_outputs_test_case_idx on public.generated_outputs(test_case_id);
create index generated_outputs_prompt_version_idx on public.generated_outputs(prompt_version_id) where prompt_version_id is not null;
create unique index generated_outputs_test_case_prompt_version_unique
  on public.generated_outputs(test_case_id, prompt_version_id)
  where prompt_version_id is not null;
create index human_reviews_project_reviewed_idx on public.human_reviews(project_id, reviewed_at desc);
create index human_reviews_generated_output_idx on public.human_reviews(generated_output_id);
create index human_review_ratings_review_idx on public.human_review_ratings(review_id);
create index human_review_ratings_criterion_idx on public.human_review_ratings(criterion_id);
create index error_reports_project_created_idx on public.error_analysis_reports(project_id, created_at desc);
create index error_reports_prompt_version_idx on public.error_analysis_reports(prompt_version_id) where prompt_version_id is not null;
create index prompt_proposal_drafts_source_prompt_idx on public.prompt_proposal_drafts(source_prompt_version_id);
create index prompt_proposal_drafts_source_report_idx on public.prompt_proposal_drafts(source_error_analysis_report_id);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.reorder_evaluation_criteria(
  p_project_id uuid,
  p_ordered_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  submitted_count integer;
  distinct_count integer;
  project_count integer;
begin
  if p_project_id is null then
    raise exception 'Project ID is required.' using errcode = '22023';
  end if;
  if p_ordered_ids is null then
    raise exception 'Ordered criterion IDs are required.' using errcode = '22023';
  end if;
  if array_position(p_ordered_ids, null) is not null then
    raise exception 'Ordered criterion IDs cannot contain null values.' using errcode = '22023';
  end if;

  select count(*), count(distinct criterion_id)
  into submitted_count, distinct_count
  from unnest(p_ordered_ids) as submitted(criterion_id);

  if submitted_count <> distinct_count then
    raise exception 'Ordered criterion IDs cannot contain duplicates.' using errcode = '22023';
  end if;

  select count(*) into project_count
  from public.evaluation_criteria
  where project_id = p_project_id;

  if submitted_count <> project_count then
    raise exception 'Ordered criterion IDs must include every criterion in the project.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_ordered_ids) as submitted(criterion_id)
    where not exists (
      select 1 from public.evaluation_criteria as criterion
      where criterion.id = submitted.criterion_id
        and criterion.project_id = p_project_id
    )
  ) then
    raise exception 'One or more criteria do not belong to this project.' using errcode = '22023';
  end if;

  update public.evaluation_criteria as criterion
  set sort_order = (submitted.position - 1)::integer
  from unnest(p_ordered_ids) with ordinality as submitted(criterion_id, position)
  where criterion.id = submitted.criterion_id
    and criterion.project_id = p_project_id;
end;
$$;

revoke execute on function public.reorder_evaluation_criteria(uuid, uuid[]) from public;
grant execute on function public.reorder_evaluation_criteria(uuid, uuid[]) to anon, authenticated;

create or replace function public.purge_expired_trashed_projects()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_count bigint;
begin
  delete from public.projects
  where trashed_at is not null
    and trashed_at <= now() - interval '30 days';

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke execute on function public.purge_expired_trashed_projects() from public;
revoke execute on function public.purge_expired_trashed_projects() from anon;
revoke execute on function public.purge_expired_trashed_projects() from authenticated;

do $$
declare
  existing_job_id bigint;
begin
  for existing_job_id in
    select jobid from cron.job where jobname = 'launchguard-purge-trashed-projects'
  loop
    perform cron.unschedule(existing_job_id);
  end loop;

  perform cron.schedule(
    'launchguard-purge-trashed-projects',
    '0 3 * * *',
    'select public.purge_expired_trashed_projects();'
  );
end;
$$;

create or replace function public.touch_workspace_from_project_activity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.workspaces set updated_at = now() where id = new.workspace_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.workspaces set updated_at = now() where id = old.workspace_id;
    return old;
  else
    update public.workspaces
    set updated_at = now()
    where id in (old.workspace_id, new.workspace_id);
    return new;
  end if;
end;
$$;

create or replace function public.touch_project_from_child_activity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.projects set updated_at = now() where id = new.project_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.projects set updated_at = now() where id = old.project_id;
    return old;
  else
    update public.projects
    set updated_at = now()
    where id in (old.project_id, new.project_id);
    return new;
  end if;
end;
$$;

create or replace function public.touch_project_from_review_rating_activity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.projects
    set updated_at = now()
    where id in (
      select project_id from public.human_reviews where id = new.review_id
    );
    return new;
  elsif tg_op = 'DELETE' then
    update public.projects
    set updated_at = now()
    where id in (
      select project_id from public.human_reviews where id = old.review_id
    );
    return old;
  else
    update public.projects
    set updated_at = now()
    where id in (
      select project_id
      from public.human_reviews
      where id in (old.review_id, new.review_id)
    );
    return new;
  end if;
end;
$$;

create or replace function public.validate_human_review_generated_output()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  output_project_id uuid;
  output_test_case_id uuid;
begin
  select generated_output.project_id, generated_output.test_case_id
  into output_project_id, output_test_case_id
  from public.generated_outputs as generated_output
  where generated_output.id = new.generated_output_id;

  if not found then
    raise exception 'Generated output does not exist.' using errcode = '23503';
  end if;

  if new.project_id is distinct from output_project_id
    or new.test_case_id is distinct from output_test_case_id then
    raise exception
      'Human review project and test case must match the referenced generated output.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create or replace function public.mark_evaluation_artifacts_stale(
  p_project_id uuid,
  p_prompt_version_ids uuid[] default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.error_analysis_reports
  set is_stale = true
  where project_id = p_project_id
    and (
      p_prompt_version_ids is null
      or prompt_version_id = any(p_prompt_version_ids)
    );

  update public.prompt_proposal_drafts
  set is_stale = true
  where project_id = p_project_id
    and (
      p_prompt_version_ids is null
      or source_prompt_version_id = any(p_prompt_version_ids)
    );
end;
$$;

create or replace function public.mark_project_artifacts_stale_from_criterion()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected_project_id uuid;
begin
  if tg_op = 'DELETE' then
    affected_project_id := old.project_id;
  else
    affected_project_id := new.project_id;
  end if;
  perform public.mark_evaluation_artifacts_stale(affected_project_id, null);
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.replace_latest_generated_output(
  p_project_id uuid,
  p_eval_run_id uuid,
  p_test_case_id uuid,
  p_prompt_version_id uuid,
  p_model_used text,
  p_output_text text,
  p_variable_usage jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_generated_output_id uuid;
begin
  if p_prompt_version_id is null then
    raise exception 'Prompt Version ID is required.' using errcode = '22004';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_test_case_id::text || ':' || p_prompt_version_id::text, 0)
  );

  if not exists (
    select 1
    from public.test_cases
    where id = p_test_case_id
      and project_id = p_project_id
  ) then
    raise exception 'Test case does not belong to this project.' using errcode = '23503';
  end if;

  if not exists (
    select 1
    from public.prompt_versions
    where id = p_prompt_version_id
      and project_id = p_project_id
  ) then
    raise exception 'Prompt Version does not belong to this project.' using errcode = '23503';
  end if;

  perform public.mark_evaluation_artifacts_stale(
    p_project_id,
    array[p_prompt_version_id]::uuid[]
  );

  delete from public.generated_outputs
  where test_case_id = p_test_case_id
    and prompt_version_id = p_prompt_version_id;

  insert into public.generated_outputs (
    project_id,
    eval_run_id,
    test_case_id,
    prompt_version_id,
    model_used,
    output_text,
    variable_usage
  )
  values (
    p_project_id,
    p_eval_run_id,
    p_test_case_id,
    p_prompt_version_id,
    p_model_used,
    p_output_text,
    coalesce(p_variable_usage, '{}'::jsonb)
  )
  returning id into new_generated_output_id;

  return new_generated_output_id;
end;
$$;

create or replace function public.save_prompt_proposal_as_version(
  p_project_id uuid,
  p_draft_id uuid,
  p_model_used text,
  p_fallback_notes text
)
returns table(saved_prompt_version_id uuid, saved_version_number integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  draft_prompt text;
  draft_proposal jsonb;
  draft_source_prompt_version_id uuid;
  draft_source_error_analysis_report_id uuid;
  draft_is_stale boolean;
  source_variable_schema jsonb;
  next_version_number integer;
  new_prompt_version_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text, 0));

  select
    draft.current_proposed_prompt,
    draft.proposal,
    draft.source_prompt_version_id,
    draft.source_error_analysis_report_id,
    draft.is_stale,
    source_prompt.variable_schema
  into
    draft_prompt,
    draft_proposal,
    draft_source_prompt_version_id,
    draft_source_error_analysis_report_id,
    draft_is_stale,
    source_variable_schema
  from public.prompt_proposal_drafts as draft
  join public.prompt_versions as source_prompt
    on source_prompt.id = draft.source_prompt_version_id
   and source_prompt.project_id = draft.project_id
  where draft.id = p_draft_id
    and draft.project_id = p_project_id;

  if not found then
    raise exception 'Prompt Proposal draft does not belong to this project.' using errcode = 'P0002';
  end if;

  if draft_is_stale then
    raise exception
      'This Prompt Proposal is stale because evaluation evidence changed. Run Error Analysis and create a fresh proposal.'
      using errcode = 'P0001';
  end if;

  select coalesce(max(prompt_version.version_number), 0) + 1
  into next_version_number
  from public.prompt_versions as prompt_version
  where prompt_version.project_id = p_project_id;

  insert into public.prompt_versions (
    project_id,
    version_number,
    system_prompt,
    model_used,
    notes,
    is_active,
    variable_schema,
    source_prompt_version_id,
    source_error_analysis_report_id
  )
  values (
    p_project_id,
    next_version_number,
    draft_prompt,
    p_model_used,
    coalesce(nullif(btrim(draft_proposal ->> 'change_summary'), ''), p_fallback_notes),
    false,
    source_variable_schema,
    draft_source_prompt_version_id,
    draft_source_error_analysis_report_id
  )
  returning id into new_prompt_version_id;

  delete from public.prompt_proposal_drafts
  where id = p_draft_id
    and project_id = p_project_id;

  return query select new_prompt_version_id, next_version_number;
end;
$$;

revoke execute on function public.save_prompt_proposal_as_version(uuid, uuid, text, text) from public;
revoke execute on function public.validate_human_review_generated_output() from public;
revoke execute on function public.mark_project_artifacts_stale_from_criterion() from public;
revoke execute on function public.mark_evaluation_artifacts_stale(uuid, uuid[]) from public;
revoke execute on function public.replace_latest_generated_output(uuid, uuid, uuid, uuid, text, text, jsonb) from public;
grant execute on function public.save_prompt_proposal_as_version(uuid, uuid, text, text) to anon, authenticated;
grant execute on function public.mark_evaluation_artifacts_stale(uuid, uuid[]) to anon, authenticated;
grant execute on function public.replace_latest_generated_output(uuid, uuid, uuid, uuid, text, text, jsonb) to anon, authenticated;

create or replace function public.delete_prompt_version_with_history(
  p_project_id uuid,
  p_prompt_version_id uuid
)
returns table(
  deleted_version_number integer,
  affected_test_case_count integer,
  deleted_evaluation_run_count integer,
  deleted_generated_output_count integer,
  deleted_human_review_count integer,
  deleted_rating_count integer,
  deleted_error_analysis_report_count integer,
  deleted_prompt_proposal_draft_count integer,
  detached_derived_version_count integer,
  preserved_shared_evaluation_run_count integer
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  selected_version_number integer;
  selected_version_is_active boolean;
  project_version_count integer;
  affected_test_case_ids uuid[] := '{}'::uuid[];
  affected_test_case_id uuid;
  replacement_prompt_version_id uuid;
  replacement_output_text text;
  replacement_model_used text;
  replacement_variable_usage jsonb;
  replacement_is_reviewed boolean;
  output_count integer := 0;
  review_count integer := 0;
  rating_count integer := 0;
  report_count integer := 0;
  proposal_count integer := 0;
  run_count integer := 0;
  derived_count integer := 0;
  preserved_run_count integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text, 0));

  if not exists (
    select 1 from public.projects as project where project.id = p_project_id
  ) then
    raise exception 'Project no longer exists.' using errcode = 'P0002';
  end if;

  select prompt_version.version_number, prompt_version.is_active
  into selected_version_number, selected_version_is_active
  from public.prompt_versions as prompt_version
  where prompt_version.id = p_prompt_version_id
    and prompt_version.project_id = p_project_id
  for update;

  if not found then
    raise exception 'Prompt Version no longer exists for this project.' using errcode = 'P0002';
  end if;
  if selected_version_is_active then
    raise exception 'Activate another Prompt Version before deleting v%.', selected_version_number
      using errcode = 'P0001';
  end if;

  select count(*) into project_version_count
  from public.prompt_versions as prompt_version
  where prompt_version.project_id = p_project_id;
  if project_version_count <= 1 then
    raise exception 'A project must keep at least one Prompt Version.' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.prompt_proposal_drafts as proposal
    join public.error_analysis_reports as report
      on report.id = proposal.source_error_analysis_report_id
    where report.project_id = p_project_id
      and report.prompt_version_id = p_prompt_version_id
      and proposal.source_prompt_version_id <> p_prompt_version_id
  ) then
    raise exception 'Prompt Version history contains inconsistent cross-version report lineage.'
      using errcode = 'P0001';
  end if;

  select coalesce(array_agg(affected.test_case_id), '{}'::uuid[])
  into affected_test_case_ids
  from (
    select generated_output.test_case_id
    from public.generated_outputs as generated_output
    where generated_output.project_id = p_project_id
      and generated_output.prompt_version_id = p_prompt_version_id
    union
    select test_case.id
    from public.test_cases as test_case
    where test_case.project_id = p_project_id
      and test_case.prompt_version_id = p_prompt_version_id
  ) as affected;

  select count(*) into preserved_run_count
  from public.eval_runs as evaluation_run
  where evaluation_run.project_id = p_project_id
    and evaluation_run.prompt_version_id = p_prompt_version_id
    and exists (
      select 1
      from public.generated_outputs as generated_output
      where generated_output.eval_run_id = evaluation_run.id
        and generated_output.prompt_version_id is distinct from p_prompt_version_id
    );

  select count(*) into derived_count
  from public.prompt_versions as derived_version
  where derived_version.project_id = p_project_id
    and derived_version.source_prompt_version_id = p_prompt_version_id;

  delete from public.prompt_proposal_drafts as proposal
  where proposal.project_id = p_project_id
    and proposal.source_prompt_version_id = p_prompt_version_id;
  get diagnostics proposal_count = row_count;

  delete from public.error_analysis_reports as report
  where report.project_id = p_project_id
    and report.prompt_version_id = p_prompt_version_id;
  get diagnostics report_count = row_count;

  delete from public.human_review_ratings as rating
  using public.human_reviews as review, public.generated_outputs as generated_output
  where rating.review_id = review.id
    and review.generated_output_id = generated_output.id
    and review.project_id = p_project_id
    and generated_output.project_id = p_project_id
    and generated_output.prompt_version_id = p_prompt_version_id;
  get diagnostics rating_count = row_count;

  delete from public.human_reviews as review
  using public.generated_outputs as generated_output
  where review.generated_output_id = generated_output.id
    and review.project_id = p_project_id
    and generated_output.project_id = p_project_id
    and generated_output.prompt_version_id = p_prompt_version_id;
  get diagnostics review_count = row_count;

  delete from public.generated_outputs as generated_output
  where generated_output.project_id = p_project_id
    and generated_output.prompt_version_id = p_prompt_version_id;
  get diagnostics output_count = row_count;

  delete from public.eval_runs as evaluation_run
  where evaluation_run.project_id = p_project_id
    and evaluation_run.prompt_version_id = p_prompt_version_id
    and not exists (
      select 1 from public.generated_outputs as generated_output
      where generated_output.eval_run_id = evaluation_run.id
    );
  get diagnostics run_count = row_count;

  foreach affected_test_case_id in array affected_test_case_ids
  loop
    select
      generated_output.prompt_version_id,
      generated_output.output_text,
      generated_output.model_used,
      generated_output.variable_usage,
      exists (
        select 1 from public.human_reviews as review
        where review.generated_output_id = generated_output.id
      )
    into
      replacement_prompt_version_id,
      replacement_output_text,
      replacement_model_used,
      replacement_variable_usage,
      replacement_is_reviewed
    from public.generated_outputs as generated_output
    join public.prompt_versions as prompt_version
      on prompt_version.id = generated_output.prompt_version_id
     and prompt_version.project_id = generated_output.project_id
    where generated_output.project_id = p_project_id
      and generated_output.test_case_id = affected_test_case_id
    order by
      prompt_version.is_active desc,
      generated_output.created_at desc,
      generated_output.id desc
    limit 1;

    if found then
      update public.test_cases as test_case
      set
        prompt_version_id = replacement_prompt_version_id,
        generated_ai_output = replacement_output_text,
        model_used = replacement_model_used,
        variable_usage = coalesce(replacement_variable_usage, '{}'::jsonb),
        status = case
          when replacement_is_reviewed then 'reviewed'::public.test_case_status
          else 'generated'::public.test_case_status
        end
      where test_case.id = affected_test_case_id
        and test_case.project_id = p_project_id;
    else
      update public.test_cases as test_case
      set
        prompt_version_id = null,
        generated_ai_output = null,
        model_used = null,
        variable_usage = '{}'::jsonb,
        status = 'draft'::public.test_case_status
      where test_case.id = affected_test_case_id
        and test_case.project_id = p_project_id;
    end if;
  end loop;

  delete from public.prompt_versions as prompt_version
  where prompt_version.id = p_prompt_version_id
    and prompt_version.project_id = p_project_id;
  if not found then
    raise exception 'Prompt Version no longer exists for this project.' using errcode = 'P0002';
  end if;

  return query select
    selected_version_number,
    cardinality(affected_test_case_ids),
    run_count,
    output_count,
    review_count,
    rating_count,
    report_count,
    proposal_count,
    derived_count,
    preserved_run_count;
end;
$$;

revoke execute on function public.delete_prompt_version_with_history(uuid, uuid) from public;
grant execute on function public.delete_prompt_version_with_history(uuid, uuid) to anon, authenticated;

create or replace function public.set_workspace_slug()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  base_slug text;
begin
  base_slug := btrim(regexp_replace(lower(btrim(new.name)), '[^a-z0-9]+', '-', 'g'), '-');
  if base_slug = '' then
    base_slug := 'workspace';
  end if;

  if new.slug is null or btrim(new.slug) = '' then
    new.slug := base_slug;
    if exists (select 1 from public.workspaces where slug = new.slug and id <> new.id) then
      new.slug := base_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    end if;
  else
    new.slug := btrim(regexp_replace(lower(btrim(new.slug)), '[^a-z0-9]+', '-', 'g'), '-');
  end if;

  return new;
end;
$$;

create trigger set_workspace_slug before insert or update of name, slug on public.workspaces
for each row execute function public.set_workspace_slug();

drop trigger if exists touch_workspaces_updated_at on public.workspaces;
create trigger touch_workspaces_updated_at before update on public.workspaces for each row execute function public.touch_updated_at();

drop trigger if exists touch_projects_updated_at on public.projects;
create trigger touch_projects_updated_at before update on public.projects for each row execute function public.touch_updated_at();

drop trigger if exists touch_criteria_updated_at on public.evaluation_criteria;
create trigger touch_criteria_updated_at before update on public.evaluation_criteria for each row execute function public.touch_updated_at();

drop trigger if exists touch_test_cases_updated_at on public.test_cases;
create trigger touch_test_cases_updated_at before update on public.test_cases for each row execute function public.touch_updated_at();

drop trigger if exists touch_prompt_proposal_drafts_updated_at on public.prompt_proposal_drafts;
create trigger touch_prompt_proposal_drafts_updated_at before update on public.prompt_proposal_drafts
for each row execute function public.touch_updated_at();

drop trigger if exists touch_workspace_from_project_activity on public.projects;
create trigger touch_workspace_from_project_activity
after insert or update or delete on public.projects
for each row execute function public.touch_workspace_from_project_activity();

drop trigger if exists touch_project_from_prompt_versions_activity on public.prompt_versions;
create trigger touch_project_from_prompt_versions_activity
after insert or update or delete on public.prompt_versions
for each row execute function public.touch_project_from_child_activity();

drop trigger if exists touch_project_from_evaluation_criteria_activity on public.evaluation_criteria;
create trigger touch_project_from_evaluation_criteria_activity
after insert or update or delete on public.evaluation_criteria
for each row execute function public.touch_project_from_child_activity();

drop trigger if exists mark_project_artifacts_stale_from_criterion on public.evaluation_criteria;
create trigger mark_project_artifacts_stale_from_criterion
after insert or update or delete on public.evaluation_criteria
for each row execute function public.mark_project_artifacts_stale_from_criterion();

drop trigger if exists touch_project_from_test_cases_activity on public.test_cases;
create trigger touch_project_from_test_cases_activity
after insert or update or delete on public.test_cases
for each row execute function public.touch_project_from_child_activity();

drop trigger if exists touch_project_from_eval_runs_activity on public.eval_runs;
create trigger touch_project_from_eval_runs_activity
after insert or update or delete on public.eval_runs
for each row execute function public.touch_project_from_child_activity();

drop trigger if exists touch_project_from_generated_outputs_activity on public.generated_outputs;
create trigger touch_project_from_generated_outputs_activity
after insert or update or delete on public.generated_outputs
for each row execute function public.touch_project_from_child_activity();

drop trigger if exists touch_project_from_human_reviews_activity on public.human_reviews;
create trigger touch_project_from_human_reviews_activity
after insert or update or delete on public.human_reviews
for each row execute function public.touch_project_from_child_activity();

drop trigger if exists validate_human_review_generated_output on public.human_reviews;
create trigger validate_human_review_generated_output
before insert or update of generated_output_id, project_id, test_case_id
on public.human_reviews
for each row execute function public.validate_human_review_generated_output();

drop trigger if exists touch_project_from_error_analysis_reports_activity on public.error_analysis_reports;
create trigger touch_project_from_error_analysis_reports_activity
after insert or update or delete on public.error_analysis_reports
for each row execute function public.touch_project_from_child_activity();

drop trigger if exists touch_project_from_prompt_proposal_drafts_activity on public.prompt_proposal_drafts;
create trigger touch_project_from_prompt_proposal_drafts_activity
after insert or update or delete on public.prompt_proposal_drafts
for each row execute function public.touch_project_from_child_activity();

drop trigger if exists touch_project_from_review_rating_activity on public.human_review_ratings;
create trigger touch_project_from_review_rating_activity
after insert or update or delete on public.human_review_ratings
for each row execute function public.touch_project_from_review_rating_activity();

alter table public.workspaces enable row level security;
alter table public.projects enable row level security;
alter table public.prompt_versions enable row level security;
alter table public.evaluation_criteria enable row level security;
alter table public.test_cases enable row level security;
alter table public.eval_runs enable row level security;
alter table public.generated_outputs enable row level security;
alter table public.human_reviews enable row level security;
alter table public.human_review_ratings enable row level security;
alter table public.error_analysis_reports enable row level security;
alter table public.prompt_proposal_drafts enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table
  public.workspaces,
  public.projects,
  public.prompt_versions,
  public.evaluation_criteria,
  public.test_cases,
  public.eval_runs,
  public.generated_outputs,
  public.human_reviews,
  public.human_review_ratings,
  public.error_analysis_reports,
  public.prompt_proposal_drafts
to anon, authenticated;

create policy "public collaborative access" on public.workspaces for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.projects for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.prompt_versions for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.evaluation_criteria for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.test_cases for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.eval_runs for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.generated_outputs for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.human_reviews for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.human_review_ratings for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.error_analysis_reports for all to anon, authenticated using (true) with check (true);
create policy "public collaborative access" on public.prompt_proposal_drafts for all to anon, authenticated using (true) with check (true);
