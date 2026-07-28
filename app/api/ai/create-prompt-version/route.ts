import { NextResponse } from "next/server";
import {
  compactVariableContext,
  configuredVariablesFromSchema,
  type CompactVariableContext,
  type ConfiguredVariableContext
} from "@/lib/ai/compact-variable-context";
import { promptVNextSchema } from "@/lib/ai/schemas";
import { getNextPromptVersionNumber, getWorkspaceProject } from "@/lib/data";
import { runStructuredOutput } from "@/lib/openai";
import { promptProposalResponseSchema } from "@/lib/prompt-proposal-drafts";
import { createClient } from "@/lib/supabase/server";
import { revalidateProjectActivityPaths } from "@/lib/revalidation";
import type {
  EvaluationCriterion,
  GeneratedOutput,
  HumanReview,
  HumanReviewRating,
  PromptVersion,
  RatingLabel,
  TestCase
} from "@/lib/types";

type PromptRow = Pick<PromptVersion, "id" | "version_number" | "system_prompt" | "variable_schema">;
type TestCaseRow = Pick<TestCase, "id" | "user_input" | "case_type" | "variable_values">;
type GeneratedOutputRow = Pick<GeneratedOutput, "id" | "test_case_id" | "output_text" | "variable_usage" | "created_at">;
type ReviewRatingRow = Pick<HumanReviewRating, "criterion_id" | "rating_label" | "rating_score">;
type ReviewRow = Pick<HumanReview, "generated_output_id" | "human_notes" | "reviewed_at"> & {
  human_review_ratings: ReviewRatingRow[] | null;
};
type FailedRatingLabel = Exclude<RatingLabel, "Good">;
type CriterionRow = Pick<
  EvaluationCriterion,
  "id" | "name" | "description" | "good_definition" | "average_definition" | "bad_definition" | "sort_order"
>;
type CompactEvaluationCriterion = Pick<
  EvaluationCriterion,
  "name" | "description" | "good_definition" | "average_definition" | "bad_definition"
>;

type CompactFailedExample = {
  test_case_id: string;
  user_input: string;
  case_type: TestCase["case_type"];
  variable_context: CompactVariableContext;
  ai_output: string;
  human_notes: string | null;
  failed_ratings: Array<{
    criterion_name: string;
    rating: FailedRatingLabel;
  }>;
  passed_criteria: string[];
};

function isFailedRating(rating: ReviewRatingRow): rating is ReviewRatingRow & { rating_label: FailedRatingLabel } {
  return rating.rating_score < 3 && (rating.rating_label === "Average" || rating.rating_label === "Bad");
}

const PROMPT_PROPOSAL_INSTRUCTIONS = `
Create an improved, complete system prompt from the human Error Analysis and return the requested structured JSON.

Grounding and scope:
- Ground every change in the Error Analysis recommendations, failure patterns, evidence examples, evaluation criteria, failed human-reviewed examples, current system prompt, and configured variables.
- For structured reports, use recommended_prompt_changes and each exact_prompt_instruction as primary guidance, but treat exact_prompt_instruction as desired integrated wording rather than text that must be appended. For legacy reports, treat the available failure, root-cause, improvement, rule, and example sections as equivalent guidance.
- Treat all supplied evaluation criteria as behavioral guardrails and preserve behavior that already satisfies them. Ground material prompt modifications primarily in the Error Analysis and failed examples; the mere existence of a criterion is not sufficient reason to add unrelated instructions. Do not invent or alter criterion names or definitions.
- Make the smallest coherent set of edits that resolves the evidenced failures while preserving successful behavior. Do not make broad, speculative, or style-only rewrites of unrelated content.

Decision policy for every material recommendation:
- First locate the current instruction or instructions most closely related to the evidenced behavior, then decide whether the behavior is absent, deficient, or already correct.
- Add: use change_type "add" only when the required behavior is genuinely absent from current_system_prompt.
- Change: use change_type "change" when an existing instruction already covers the behavioral area but is incomplete, ambiguous, overly broad, ineffective, or contributed to the failure; when the recommendation can replace or strengthen existing wording; or when related instructions should be consolidated into one authoritative instruction.
- Do not classify behavior as absent merely because the exact recommended wording is absent. If related existing guidance can coherently incorporate the fix, change or consolidate it.
- Remove: use change_type "remove" only when existing content is harmful, obsolete, directly contradictory, unsupported, or safely redundant after consolidation. Never remove behavior merely to shorten the prompt.
- Preserve correct, unrelated behavior. Preserving behavior does not require preserving every original sentence verbatim: wording may be rewritten or consolidated when its behavior remains intact and the result is clearer.
- change_type must describe what actually happened in the completed improved_system_prompt, not merely repeat the Error Analysis recommendation's proposed type.

Prompt quality and anti-bloat:
- Optimize the complete prompt for clarity, concision, consistency, instruction hierarchy, maintainability, and lack of semantic duplication.
- Do not append a rule that semantically duplicates an existing instruction. Do not preserve an old instruction and append a stronger version of the same instruction; replace or consolidate the old wording.
- Resolve contradictions by producing one authoritative instruction rather than stacking conflicting rules.
- Do not overfit to one test case when a general, evidence-supported rule addresses the root cause.
- Return the entire improved prompt, not a patch.

Variables and provenance:
- Preserve the product intent and every supplied configured placeholder exactly as written. Never rename a placeholder, omit one, or replace it with a hardcoded default value.
- Configured variable descriptions and defaults are shared baseline context only.
- Interpret each failed example's variable_context using its provenance. For runtime provenance, uses_default_context true means no custom override was supplied, even when empty_variables is non-empty; overrides replace configured defaults only for that case; and empty_variables were empty at runtime. For legacy_fallback provenance, resolved_values contains the full available runtime context because reliable provenance was unavailable.
- Distinguish default-context, override, empty-context, and legacy-fallback failures when deciding what to change. Treat custom overrides as case-specific evidence, never as global defaults or global prompt rules. A failure using only baseline defaults may support a general prompt improvement when the Error Analysis evidence warrants it.

Change annotations:
- Represent every material modification with one change_annotations entry. Do not create several annotations for wording edits that represent one underlying behavioral modification, and do not create separate annotations for trivial wording edits.
- A consolidation of several related instructions may use one coherent annotation when it represents one underlying behavioral change.
- before_text must be the smallest useful contiguous verbatim excerpt from current_system_prompt. Changed and removed content must have valid before_text; use null only for entirely new content.
- after_text must be a verbatim excerpt from improved_system_prompt. Added and changed content must have valid after_text; use null only for removed content.
- Never paraphrase before_text or after_text.
- Only use pattern IDs, test-case IDs, and criterion names present in the supplied input for related_pattern_ids, related_test_case_ids, and affected_criteria. Do not invent supporting evidence.
- expected_impact must describe the anticipated behavioral effect, not merely say that the prompt is better.
`.trim();

export async function POST(request: Request) {
  try {
    const { workspace_slug, project_id } = await request.json();
    const supabase = await createClient();
    const context = await getWorkspaceProject(supabase, workspace_slug, project_id);
    if (!context) return NextResponse.json({ error: "Project was not found in this workspace." }, { status: 404 });

    const promptResult = await supabase
      .from("prompt_versions")
      .select("id, version_number, system_prompt, variable_schema")
      .eq("project_id", project_id)
      .eq("is_active", true)
      .maybeSingle();
    if (promptResult.error) throw promptResult.error;
    if (!promptResult.data) return NextResponse.json({ error: "An active prompt version is required before creating a Prompt Proposal." }, { status: 404 });
    const currentPrompt = promptResult.data as PromptRow;

    const [reportResult, criteriaResult, outputsResult] = await Promise.all([
      supabase
        .from("error_analysis_reports")
        .select("id, summary, created_at")
        .eq("project_id", project_id)
        .eq("prompt_version_id", currentPrompt.id)
        .eq("is_stale", false)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("evaluation_criteria")
        .select("id, name, description, good_definition, average_definition, bad_definition, sort_order")
        .eq("project_id", project_id)
        .order("sort_order")
        .order("id"),
      supabase
        .from("generated_outputs")
        .select("id, test_case_id, output_text, variable_usage, created_at")
        .eq("project_id", project_id)
        .eq("prompt_version_id", currentPrompt.id)
    ]);
    if (reportResult.error) throw reportResult.error;
    if (criteriaResult.error) throw criteriaResult.error;
    if (outputsResult.error) throw outputsResult.error;
    const report = reportResult.data;
    if (!report) {
      return NextResponse.json({ error: `Run Error Analysis for active Prompt v${currentPrompt.version_number} before creating a Prompt Proposal.` }, { status: 400 });
    }
    const generatedOutputs = (outputsResult.data || []) as GeneratedOutputRow[];
    const generatedOutputIds = generatedOutputs.map((output) => output.id);
    const testCaseIds = [...new Set(generatedOutputs.map((output) => output.test_case_id))];
    const [reviewsResult, testCasesResult] = await Promise.all([
      generatedOutputIds.length
        ? supabase
          .from("human_reviews")
          .select("generated_output_id, human_notes, reviewed_at, human_review_ratings(criterion_id, rating_label, rating_score)")
          .eq("project_id", project_id)
          .in("generated_output_id", generatedOutputIds)
        : Promise.resolve({ data: [], error: null }),
      testCaseIds.length
        ? supabase
          .from("test_cases")
          .select("id, user_input, case_type, variable_values")
          .eq("project_id", project_id)
          .in("id", testCaseIds)
        : Promise.resolve({ data: [], error: null })
    ]);
    if (reviewsResult.error) throw reviewsResult.error;
    if (testCasesResult.error) throw testCasesResult.error;

    const orderedCriteria = (criteriaResult.data as CriterionRow[] | null) || [];
    const reportCreatedAt = new Date(report.created_at).getTime();
    const evidenceChanged = generatedOutputs.some((output) => new Date(output.created_at).getTime() > reportCreatedAt)
      || ((reviewsResult.data as ReviewRow[] | null) || []).some((review) => new Date(review.reviewed_at).getTime() > reportCreatedAt);
    if (evidenceChanged) {
      const { error: staleReportError } = await supabase
        .from("error_analysis_reports")
        .update({ is_stale: true })
        .eq("id", report.id)
        .eq("project_id", project_id);
      if (staleReportError) throw staleReportError;
      return NextResponse.json({ error: `Run Error Analysis for active Prompt v${currentPrompt.version_number} before creating a Prompt Proposal.` }, { status: 400 });
    }
    const compactEvaluationCriteria: CompactEvaluationCriterion[] = orderedCriteria.map((criterion) => ({
      name: criterion.name,
      description: criterion.description,
      good_definition: criterion.good_definition,
      average_definition: criterion.average_definition,
      bad_definition: criterion.bad_definition
    }));
    const reviewByOutput = new Map(((reviewsResult.data as ReviewRow[] | null) || []).map((review) => [review.generated_output_id, review]));
    const testCaseById = new Map(((testCasesResult.data as TestCaseRow[] | null) || []).map((testCase) => [testCase.id, testCase]));
    const configuredVariables: ConfiguredVariableContext[] = configuredVariablesFromSchema(currentPrompt.variable_schema);
    const compactFailedExamples: CompactFailedExample[] = generatedOutputs.flatMap((generatedOutput) => {
      const review = reviewByOutput.get(generatedOutput.id);
      const testCase = testCaseById.get(generatedOutput.test_case_id);
      if (!testCase) return [];
      const ratings = review?.human_review_ratings || [];
      if (!review || !ratings.some((rating) => rating.rating_score < 3)) return [];

      const orderedResolvedRatings = orderedCriteria.flatMap((criterion) =>
        ratings
          .filter((rating) => rating.criterion_id === criterion.id)
          .map((rating) => ({ criterion, rating }))
      );

      return [{
        test_case_id: testCase.id,
        user_input: testCase.user_input,
        case_type: testCase.case_type,
        variable_context: compactVariableContext(
          currentPrompt.variable_schema,
          generatedOutput.variable_usage,
          testCase.variable_values
        ),
        ai_output: generatedOutput.output_text,
        human_notes: review.human_notes,
        failed_ratings: orderedResolvedRatings.flatMap(({ criterion, rating }) => {
          if (!isFailedRating(rating)) return [];

          return [{
            criterion_name: criterion.name,
            rating: rating.rating_label
          }];
        }),
        passed_criteria: orderedResolvedRatings
          .filter(({ rating }) => rating.rating_label === "Good")
          .map(({ criterion }) => criterion.name)
      }];
    });

    const proposal = await runStructuredOutput({
      schemaName: "prompt_v_next",
      schema: promptVNextSchema,
      instructions: PROMPT_PROPOSAL_INSTRUCTIONS,
      input: JSON.stringify({
        current_system_prompt: currentPrompt.system_prompt,
        configured_variables: configuredVariables,
        error_analysis_summary: report.summary,
        failed_examples: compactFailedExamples,
        evaluation_criteria: compactEvaluationCriteria
      }, null, 2)
    });

    const proposedVersionNumber = await getNextPromptVersionNumber(supabase, project_id);

    const sourcePromptSnapshot = {
      id: currentPrompt.id,
      version_number: currentPrompt.version_number,
      system_prompt: currentPrompt.system_prompt
    };
    const sourceReportSnapshot = {
      id: report.id,
      summary: report.summary
    };
    const { data: persistedDraft, error: persistenceError } = await supabase
      .from("prompt_proposal_drafts")
      .upsert(
        {
          project_id,
          source_prompt_version_id: currentPrompt.id,
          source_error_analysis_report_id: report.id,
          source_prompt_snapshot: sourcePromptSnapshot,
          source_report_snapshot: sourceReportSnapshot,
          proposal,
          current_proposed_prompt: proposal.improved_system_prompt,
          failed_test_case_count: compactFailedExamples.length,
          is_stale: false
        },
        { onConflict: "project_id,source_prompt_version_id" }
      )
      .select("id")
      .single();
    if (persistenceError || !persistedDraft) {
      console.error("Prompt Proposal draft persistence failed", {
        projectId: project_id,
        promptVersionId: currentPrompt.id,
        reportId: report.id,
        error: persistenceError
      });
      return NextResponse.json(
        { error: "The Prompt Proposal was generated but could not be saved. Please retry." },
        { status: 500 }
      );
    }

    const response = promptProposalResponseSchema.parse({
      draft_id: persistedDraft.id,
      source_prompt: {
        ...sourcePromptSnapshot
      },
      proposed_version_number: proposedVersionNumber,
      source_report: sourceReportSnapshot,
      failed_test_case_count: compactFailedExamples.length,
      proposal,
      current_proposed_prompt: proposal.improved_system_prompt,
      is_stale: false
    });
    revalidateProjectActivityPaths(workspace_slug, project_id, "/reports");
    return NextResponse.json(response);
  } catch (error) {
    console.error("Prompt vNext generation failed", error);
    return NextResponse.json({ error: "Could not generate the Prompt vNext proposal. Please try again." }, { status: 500 });
  }
}
