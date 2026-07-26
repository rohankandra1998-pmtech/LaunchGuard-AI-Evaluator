-- Preserve one current evaluation result per test case and Prompt Version.
-- The compatibility fields on test_cases remain mirrors only.

alter table public.error_analysis_reports
  add column if not exists is_stale boolean not null default false;

alter table public.prompt_proposal_drafts
  add column if not exists is_stale boolean not null default false;

-- Keep the most relevant row for each version-specific result. Prefer the row
-- represented by the test_cases compatibility mirror, then newest creation time
-- and ID for a deterministic legacy fallback.
with ranked_outputs as (
  select
    generated_output.id,
    row_number() over (
      partition by generated_output.test_case_id, generated_output.prompt_version_id
      order by
        case
          when test_case.prompt_version_id = generated_output.prompt_version_id
            and test_case.generated_ai_output = generated_output.output_text
            and (test_case.model_used is null or test_case.model_used = generated_output.model_used)
          then 0
          else 1
        end,
        generated_output.created_at desc,
        generated_output.id desc
    ) as result_rank
  from public.generated_outputs as generated_output
  join public.test_cases as test_case
    on test_case.id = generated_output.test_case_id
  where generated_output.prompt_version_id is not null
)
delete from public.generated_outputs as generated_output
using ranked_outputs
where generated_output.id = ranked_outputs.id
  and ranked_outputs.result_rank > 1;

-- Preserve compatibility-mirror outputs that never received a history row.
insert into public.generated_outputs (
  project_id,
  eval_run_id,
  test_case_id,
  prompt_version_id,
  model_used,
  output_text,
  variable_usage,
  created_at
)
select
  test_case.project_id,
  null,
  test_case.id,
  test_case.prompt_version_id,
  coalesce(test_case.model_used, prompt_version.model_used),
  test_case.generated_ai_output,
  coalesce(test_case.variable_usage, '{}'::jsonb),
  coalesce(test_case.updated_at, test_case.created_at, now())
from public.test_cases as test_case
join public.prompt_versions as prompt_version
  on prompt_version.id = test_case.prompt_version_id
 and prompt_version.project_id = test_case.project_id
where test_case.generated_ai_output is not null
  and test_case.prompt_version_id is not null
  and not exists (
    select 1
    from public.generated_outputs as generated_output
    where generated_output.test_case_id = test_case.id
      and generated_output.prompt_version_id = test_case.prompt_version_id
  );

create unique index if not exists generated_outputs_test_case_prompt_version_unique
  on public.generated_outputs(test_case_id, prompt_version_id)
  where prompt_version_id is not null;

alter table public.human_reviews
  add column if not exists generated_output_id uuid;

-- Prefer the compatibility mirror's Prompt Version for legacy reviews. If that
-- pair cannot be resolved, link the newest valid version-specific output for
-- the same test case. This fallback is intentionally limited to migration data.
with review_candidates as (
  select
    human_review.id as review_id,
    generated_output.id as generated_output_id,
    row_number() over (
      partition by human_review.id
      order by
        case
          when generated_output.prompt_version_id = test_case.prompt_version_id then 0
          else 1
        end,
        generated_output.created_at desc,
        generated_output.id desc
    ) as candidate_rank
  from public.human_reviews as human_review
  join public.test_cases as test_case
    on test_case.id = human_review.test_case_id
   and test_case.project_id = human_review.project_id
  join public.generated_outputs as generated_output
    on generated_output.test_case_id = human_review.test_case_id
   and generated_output.project_id = human_review.project_id
   and generated_output.prompt_version_id is not null
  where human_review.generated_output_id is null
)
update public.human_reviews as human_review
set generated_output_id = review_candidates.generated_output_id
from review_candidates
where human_review.id = review_candidates.review_id
  and review_candidates.candidate_rank = 1;

do $$
declare
  unresolved_review_count integer;
begin
  select count(*)
  into unresolved_review_count
  from public.human_reviews
  where generated_output_id is null;

  if unresolved_review_count > 0 then
    raise exception
      'Prompt-Version history migration could not link % human review(s) to a valid generated output.',
      unresolved_review_count
      using errcode = 'P0001';
  end if;
end;
$$;

alter table public.human_reviews
  alter column generated_output_id set not null;

alter table public.human_reviews
  drop constraint if exists human_reviews_generated_output_id_fkey;

alter table public.human_reviews
  add constraint human_reviews_generated_output_id_fkey
  foreign key (generated_output_id)
  references public.generated_outputs(id)
  on delete cascade;

alter table public.human_reviews
  drop constraint if exists human_reviews_test_case_id_key;

alter table public.human_reviews
  drop constraint if exists human_reviews_generated_output_id_key;

alter table public.human_reviews
  add constraint human_reviews_generated_output_id_key unique (generated_output_id);

create index if not exists human_reviews_generated_output_idx
  on public.human_reviews(generated_output_id);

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

drop trigger if exists validate_human_review_generated_output on public.human_reviews;
create trigger validate_human_review_generated_output
before insert or update of generated_output_id, project_id, test_case_id
on public.human_reviews
for each row
execute function public.validate_human_review_generated_output();

alter table public.prompt_proposal_drafts
  drop constraint if exists prompt_proposal_drafts_one_per_project;

alter table public.prompt_proposal_drafts
  drop constraint if exists prompt_proposal_drafts_project_source_prompt_key;

alter table public.prompt_proposal_drafts
  add constraint prompt_proposal_drafts_project_source_prompt_key
  unique (project_id, source_prompt_version_id);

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

drop trigger if exists mark_project_artifacts_stale_from_criterion on public.evaluation_criteria;
create trigger mark_project_artifacts_stale_from_criterion
after insert or update or delete on public.evaluation_criteria
for each row
execute function public.mark_project_artifacts_stale_from_criterion();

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

revoke execute on function public.validate_human_review_generated_output() from public;
revoke execute on function public.mark_project_artifacts_stale_from_criterion() from public;
revoke execute on function public.mark_evaluation_artifacts_stale(uuid, uuid[]) from public;
revoke execute on function public.replace_latest_generated_output(uuid, uuid, uuid, uuid, text, text, jsonb) from public;
revoke execute on function public.save_prompt_proposal_as_version(uuid, uuid, text, text) from public;

grant execute on function public.mark_evaluation_artifacts_stale(uuid, uuid[]) to anon, authenticated;
grant execute on function public.replace_latest_generated_output(uuid, uuid, uuid, uuid, text, text, jsonb) to anon, authenticated;
grant execute on function public.save_prompt_proposal_as_version(uuid, uuid, text, text) to anon, authenticated;
