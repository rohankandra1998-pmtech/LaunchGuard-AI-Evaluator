import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { PromptVersionsHeroIllustration } from "@/components/prompt-versions-hero-illustration";
import { PromptVersionsWorkspace } from "@/components/prompt-versions-workspace";
import type { PromptVersionSummary } from "@/components/prompt-version-card";
import { ButtonLink } from "@/components/ui";
import { getWorkspaceProject, projectPath } from "@/lib/data";
import type { PromptVariable, PromptVersionHistorySummary } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";

type VersionHistoryRow = {
  id: string;
  prompt_version_id: string | null;
};

function emptyHistorySummary(): PromptVersionHistorySummary {
  return {
    evaluationRunCount: 0,
    generatedOutputCount: 0,
    reviewedOutputCount: 0,
    ratingCount: 0,
    errorAnalysisReportCount: 0,
    promptProposalDraftCount: 0,
    affectedTestCaseCount: 0,
    derivedVersionCount: 0,
    hasHistory: false
  };
}

export default async function PromptsPage({ params }: { params: Promise<{ workspaceSlug: string; projectId: string }> }) {
  const { workspaceSlug, projectId } = await params;
  const supabase = await createClient();
  const context = await getWorkspaceProject(supabase, workspaceSlug, projectId);
  if (!context) notFound();
  const [
    versionsResult,
    testCasesResult,
    evaluationRunsResult,
    generatedOutputsResult,
    reviewsResult,
    reportsResult,
    proposalDraftsResult
  ] = await Promise.all([
    supabase
      .from("prompt_versions")
      .select("id, version_number, system_prompt, model_used, notes, is_active, variable_schema, source_prompt_version_id, created_at")
      .eq("project_id", projectId)
      .order("version_number"),
    supabase.from("test_cases").select("id, prompt_version_id").eq("project_id", projectId),
    supabase.from("eval_runs").select("id, prompt_version_id").eq("project_id", projectId),
    supabase.from("generated_outputs").select("id, prompt_version_id, test_case_id").eq("project_id", projectId),
    supabase
      .from("human_reviews")
      .select("id, generated_output_id, human_review_ratings(id)")
      .eq("project_id", projectId),
    supabase.from("error_analysis_reports").select("id, prompt_version_id").eq("project_id", projectId),
    supabase.from("prompt_proposal_drafts").select("id, source_prompt_version_id").eq("project_id", projectId)
  ]);

  for (const result of [
    versionsResult,
    testCasesResult,
    evaluationRunsResult,
    generatedOutputsResult,
    reviewsResult,
    reportsResult,
    proposalDraftsResult
  ]) {
    if (result.error) throw result.error;
  }

  const versions = versionsResult.data ?? [];
  const historyByVersion = new Map<string, PromptVersionHistorySummary>(
    versions.map((version) => [version.id, emptyHistorySummary()])
  );
  const affectedTestCasesByVersion = new Map<string, Set<string>>();
  const outputVersionById = new Map<string, string>();

  const summaryFor = (versionId: string | null) => (
    versionId ? historyByVersion.get(versionId) : undefined
  );
  const increment = (
    versionId: string | null,
    key: keyof Omit<PromptVersionHistorySummary, "hasHistory">
  ) => {
    const summary = summaryFor(versionId);
    if (summary) summary[key] += 1;
  };
  const addAffectedTestCase = (versionId: string | null, testCaseId: string) => {
    if (!versionId || !historyByVersion.has(versionId)) return;
    const ids = affectedTestCasesByVersion.get(versionId) ?? new Set<string>();
    ids.add(testCaseId);
    affectedTestCasesByVersion.set(versionId, ids);
  };

  for (const row of (evaluationRunsResult.data ?? []) as VersionHistoryRow[]) {
    increment(row.prompt_version_id, "evaluationRunCount");
  }
  for (const output of generatedOutputsResult.data ?? []) {
    increment(output.prompt_version_id, "generatedOutputCount");
    addAffectedTestCase(output.prompt_version_id, output.test_case_id);
    if (output.prompt_version_id) outputVersionById.set(output.id, output.prompt_version_id);
  }
  for (const testCase of testCasesResult.data ?? []) {
    addAffectedTestCase(testCase.prompt_version_id, testCase.id);
  }
  for (const review of reviewsResult.data ?? []) {
    const versionId = outputVersionById.get(review.generated_output_id) ?? null;
    increment(versionId, "reviewedOutputCount");
    const ratings = Array.isArray(review.human_review_ratings) ? review.human_review_ratings : [];
    const summary = summaryFor(versionId);
    if (summary) summary.ratingCount += ratings.length;
  }
  for (const row of (reportsResult.data ?? []) as VersionHistoryRow[]) {
    increment(row.prompt_version_id, "errorAnalysisReportCount");
  }
  for (const draft of proposalDraftsResult.data ?? []) {
    increment(draft.source_prompt_version_id, "promptProposalDraftCount");
  }
  for (const version of versions) {
    increment(version.source_prompt_version_id, "derivedVersionCount");
  }
  for (const [versionId, summary] of historyByVersion) {
    summary.affectedTestCaseCount = affectedTestCasesByVersion.get(versionId)?.size ?? 0;
    summary.hasHistory = (
      summary.evaluationRunCount
      + summary.generatedOutputCount
      + summary.reviewedOutputCount
      + summary.ratingCount
      + summary.errorAnalysisReportCount
      + summary.promptProposalDraftCount
    ) > 0;
  }

  const promptVersions: PromptVersionSummary[] = versions.map((version) => ({
    ...version,
    variable_schema: Array.isArray(version.variable_schema)
      ? (version.variable_schema as PromptVariable[])
      : [],
    history: historyByVersion.get(version.id) ?? emptyHistorySummary()
  }));

  return (
    <div className="mx-auto min-w-0 max-w-[1680px] pb-8">
      <header className="mb-6 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-guard-ink">Prompt Versions</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-guard-muted">
            Manage and iterate on prompt versions. The active version is used as the default for evaluations and deployments.
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-4 lg:justify-end">
          <PromptVersionsHeroIllustration />
          <ButtonLink href={projectPath(workspaceSlug, projectId, "/prompts/new")}>
            <Plus aria-hidden="true" className="mr-2 h-4 w-4" />
            New Prompt Version
          </ButtonLink>
        </div>
      </header>

      <PromptVersionsWorkspace
        projectId={projectId}
        versions={promptVersions}
        workspaceSlug={workspaceSlug}
      />
    </div>
  );
}
