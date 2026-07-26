import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project-overview";
import { getWorkspaceProject } from "@/lib/data";
import { deriveProjectOverviewState } from "@/lib/project-overview";
import { createClient } from "@/lib/supabase/server";

export default async function ProjectPage({ params }: { params: Promise<{ workspaceSlug: string; projectId: string }> }) {
  const { workspaceSlug, projectId } = await params;
  const supabase = await createClient();
  const context = await getWorkspaceProject(supabase, workspaceSlug, projectId);
  if (!context) notFound();
  const [promptsResult, criteriaResult, testCasesResult, generatedOutputsResult, reviewsResult] = await Promise.all([
    supabase
      .from("prompt_versions")
      .select("id, version_number, is_active")
      .eq("project_id", projectId)
      .order("version_number"),
    supabase
      .from("evaluation_criteria")
      .select("id")
      .eq("project_id", projectId),
    supabase
      .from("test_cases")
      .select("id")
      .eq("project_id", projectId),
    supabase
      .from("generated_outputs")
      .select("id, test_case_id, prompt_version_id")
      .eq("project_id", projectId),
    supabase
      .from("human_reviews")
      .select("generated_output_id")
      .eq("project_id", projectId)
  ]);
  for (const result of [promptsResult, criteriaResult, testCasesResult, generatedOutputsResult, reviewsResult]) {
    if (result.error) throw result.error;
  }

  const prompts = promptsResult.data ?? [];
  const criteria = criteriaResult.data ?? [];
  const testCases = testCasesResult.data ?? [];
  const generatedOutputs = generatedOutputsResult.data ?? [];
  const reviews = reviewsResult.data ?? [];
  const state = deriveProjectOverviewState({
    criteriaCount: criteria.length,
    generatedOutputs,
    promptVersions: prompts,
    reviews,
    testCases
  });

  return <ProjectOverview
    criteriaCount={criteria.length}
    project={context.project}
    promptCount={prompts.length}
    state={state}
    workspaceSlug={workspaceSlug}
  />;
}
