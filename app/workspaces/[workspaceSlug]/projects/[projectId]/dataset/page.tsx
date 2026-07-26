import { DatasetWorkspace } from "@/components/dataset-workspace";
import { notFound } from "next/navigation";
import { getProductModel, getReasoningModel } from "@/lib/openai";
import { createClient } from "@/lib/supabase/server";

const overviewActions = new Set(["add-test-case", "run-outputs", "review"] as const);

export default async function DatasetPage({
  params,
  searchParams
}: {
  params: Promise<{ workspaceSlug: string; projectId: string }>;
  searchParams: Promise<{ action?: string }>;
}) {
  const { workspaceSlug, projectId } = await params;
  const { action } = await searchParams;
  const initialAction = action && overviewActions.has(action as "add-test-case" | "run-outputs" | "review")
    ? action as "add-test-case" | "run-outputs" | "review"
    : undefined;
  const supabase = await createClient();
  const [projectResult, promptsResult, criteriaResult, testCasesResult, generatedOutputsResult, reviewsResult] = await Promise.all([
    supabase.from("projects").select("*").eq("id", projectId).single(),
    supabase.from("prompt_versions").select("*").eq("project_id", projectId).order("version_number"),
    supabase.from("evaluation_criteria").select("*").eq("project_id", projectId).order("sort_order").order("created_at").order("id"),
    supabase.from("test_cases").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("generated_outputs").select("*").eq("project_id", projectId),
    supabase.from("human_reviews").select("*").eq("project_id", projectId)
  ]);
  if (projectResult.error) throw projectResult.error;
  if (promptsResult.error) throw promptsResult.error;
  if (testCasesResult.error) throw testCasesResult.error;
  if (generatedOutputsResult.error) throw generatedOutputsResult.error;
  if (reviewsResult.error) throw reviewsResult.error;
  const project = projectResult.data;
  if (!project) notFound();

  let criteria = criteriaResult.data;
  if (criteriaResult.error?.code === "42703") {
    const fallback = await supabase.from("evaluation_criteria").select("*").eq("project_id", projectId).order("created_at").order("id");
    if (fallback.error) throw fallback.error;
    criteria = fallback.data?.map((criterion, index) => ({ ...criterion, sort_order: index })) || [];
  } else if (criteriaResult.error) {
    throw criteriaResult.error;
  }

  const prompts = promptsResult.data;
  const testCases = testCasesResult.data;
  const generatedOutputs = generatedOutputsResult.data;
  const reviews = reviewsResult.data;
  const reviewIds = (reviews || []).map((review) => review.id);
  const ratingsResult = reviewIds.length
    ? await supabase.from("human_review_ratings").select("*").in("review_id", reviewIds)
    : { data: [], error: null };
  if (ratingsResult.error) throw ratingsResult.error;

  return (
    <DatasetWorkspace
      workspaceSlug={workspaceSlug}
      project={project}
      promptVersions={prompts || []}
      criteria={criteria || []}
      testCases={testCases || []}
      generatedOutputs={generatedOutputs || []}
      reviews={reviews || []}
      ratings={ratingsResult.data || []}
      supportedModels={[...new Set([getProductModel(), getReasoningModel()])]}
      initialAction={initialAction}
    />
  );
}
