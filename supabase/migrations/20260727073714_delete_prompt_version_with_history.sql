-- Permanently delete one inactive Prompt Version and only its version-specific
-- evaluation history while preserving the shared Golden Dataset.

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
    select 1
    from public.projects as project
    where project.id = p_project_id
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
    raise exception
      'Activate another Prompt Version before deleting v%.',
      selected_version_number
      using errcode = 'P0001';
  end if;

  select count(*)
  into project_version_count
  from public.prompt_versions as prompt_version
  where prompt_version.project_id = p_project_id;

  if project_version_count <= 1 then
    raise exception
      'A project must keep at least one Prompt Version.'
      using errcode = 'P0001';
  end if;

  -- A report should never be the source of a proposal for a different Prompt
  -- Version. Abort instead of allowing that inconsistent legacy relationship
  -- to cascade-delete another version's draft.
  if exists (
    select 1
    from public.prompt_proposal_drafts as proposal
    join public.error_analysis_reports as report
      on report.id = proposal.source_error_analysis_report_id
    where report.project_id = p_project_id
      and report.prompt_version_id = p_prompt_version_id
      and proposal.source_prompt_version_id <> p_prompt_version_id
  ) then
    raise exception
      'Prompt Version history contains inconsistent cross-version report lineage.'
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

  select count(*)
  into preserved_run_count
  from public.eval_runs as evaluation_run
  where evaluation_run.project_id = p_project_id
    and evaluation_run.prompt_version_id = p_prompt_version_id
    and exists (
      select 1
      from public.generated_outputs as generated_output
      where generated_output.eval_run_id = evaluation_run.id
        and generated_output.prompt_version_id is distinct from p_prompt_version_id
    );

  select count(*)
  into derived_count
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

  -- Preserve an inconsistent legacy run when a remaining output from another
  -- Prompt Version still points at it.
  delete from public.eval_runs as evaluation_run
  where evaluation_run.project_id = p_project_id
    and evaluation_run.prompt_version_id = p_prompt_version_id
    and not exists (
      select 1
      from public.generated_outputs as generated_output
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
        select 1
        from public.human_reviews as review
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

  return query
  select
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
