import { NextResponse } from "next/server";
import { getWorkspaceProject } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { todaySlug } from "@/lib/utils";

function csv(value: unknown) {
  const text = value == null ? "" : typeof value === "string" ? value : JSON.stringify(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "launchguard-project";
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");
    const workspaceSlug = searchParams.get("workspaceSlug");
    if (!projectId || !workspaceSlug) {
      return NextResponse.json({ error: "workspaceSlug and projectId are required." }, { status: 400 });
    }

    const supabase = await createClient();
    const context = await getWorkspaceProject(supabase, workspaceSlug, projectId);
    if (!context) return NextResponse.json({ error: "Project was not found in this workspace." }, { status: 404 });

    const [testCasesResult, generatedOutputsResult, promptVersionsResult, reviewsResult, criteriaResult] = await Promise.all([
      supabase.from("test_cases").select("*").eq("project_id", projectId).order("created_at"),
      supabase.from("generated_outputs").select("*").eq("project_id", projectId).order("created_at"),
      supabase.from("prompt_versions").select("*").eq("project_id", projectId),
      supabase.from("human_reviews").select("*").eq("project_id", projectId),
      supabase.from("evaluation_criteria").select("*").eq("project_id", projectId)
    ]);
    for (const result of [testCasesResult, generatedOutputsResult, promptVersionsResult, reviewsResult, criteriaResult]) {
      if (result.error) throw result.error;
    }
    const testCases = testCasesResult.data || [];
    const generatedOutputs = generatedOutputsResult.data || [];
    const promptVersions = promptVersionsResult.data || [];
    const reviews = reviewsResult.data || [];
    const criteria = criteriaResult.data || [];
    const reviewIds = (reviews || []).map((review) => review.id);
    const { data: ratings, error: ratingsError } = reviewIds.length
      ? await supabase.from("human_review_ratings").select("*").in("review_id", reviewIds)
      : { data: [], error: null };
    if (ratingsError) throw ratingsError;

    const promptMap = new Map(promptVersions.map((prompt) => [prompt.id, `v${prompt.version_number}`]));
    const reviewMap = new Map(reviews.map((review) => [review.generated_output_id, review]));
    const criterionMap = new Map(criteria.map((criterion) => [criterion.id, criterion.name]));
    const ratingsByReview = new Map<string, string[]>();
    (ratings || []).forEach((rating) => {
      const label = `${criterionMap.get(rating.criterion_id) || rating.criterion_id}: ${rating.rating_label} (${rating.rating_score})`;
      ratingsByReview.set(rating.review_id, [...(ratingsByReview.get(rating.review_id) || []), label]);
    });

    const header = [
      "workspace_name", "project_name", "prompt_version", "model_used", "test_case_id", "user_input",
      "case_type", "variable_values", "variable_usage", "ai_output", "criterion_ratings",
      "human_notes", "review_status", "generated_at", "reviewed_at"
    ];
    const outputsByTestCase = new Map<string, typeof generatedOutputs>();
    for (const output of generatedOutputs) {
      outputsByTestCase.set(output.test_case_id, [...(outputsByTestCase.get(output.test_case_id) || []), output]);
    }
    const rows = testCases.flatMap((testCase) => {
      const outputs = outputsByTestCase.get(testCase.id) || [];
      if (!outputs.length) {
        return [[
          context.workspace.name,
          context.project.name,
          "",
          "",
          testCase.id,
          testCase.user_input,
          testCase.case_type,
          testCase.variable_values,
          {},
          "",
          "",
          "",
          "Draft",
          "",
          ""
        ]];
      }

      return outputs.map((output) => {
        const review = reviewMap.get(output.id);
        return [
          context.workspace.name,
          context.project.name,
          output.prompt_version_id ? promptMap.get(output.prompt_version_id) || "" : "",
          output.model_used,
          testCase.id,
          testCase.user_input,
          testCase.case_type,
          testCase.variable_values,
          output.variable_usage,
          output.output_text,
          review ? ratingsByReview.get(review.id)?.join("; ") : "",
          review?.human_notes,
          review ? "Reviewed" : "Ready to Review",
          output.created_at,
          review?.reviewed_at
        ];
      });
    });

    const body = [header, ...rows].map((row) => row.map(csv).join(",")).join("\n");
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug(context.project.name)}-${todaySlug()}.csv"`
      }
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
  }
}
