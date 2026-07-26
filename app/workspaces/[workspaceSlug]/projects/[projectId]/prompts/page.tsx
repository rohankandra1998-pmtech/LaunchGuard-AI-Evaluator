import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { PromptVersionsHeroIllustration } from "@/components/prompt-versions-hero-illustration";
import { PromptVersionsWorkspace } from "@/components/prompt-versions-workspace";
import type { PromptVersionSummary } from "@/components/prompt-version-card";
import { ButtonLink } from "@/components/ui";
import { getWorkspaceProject, projectPath } from "@/lib/data";
import type { PromptVariable } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";

export default async function PromptsPage({ params }: { params: Promise<{ workspaceSlug: string; projectId: string }> }) {
  const { workspaceSlug, projectId } = await params;
  const supabase = await createClient();
  const context = await getWorkspaceProject(supabase, workspaceSlug, projectId);
  if (!context) notFound();
  const { data: versions, error } = await supabase
    .from("prompt_versions")
    .select("id, version_number, system_prompt, model_used, notes, is_active, variable_schema, created_at")
    .eq("project_id", projectId)
    .order("version_number");
  if (error) throw error;

  const promptVersions: PromptVersionSummary[] = (versions ?? []).map((version) => ({
    ...version,
    variable_schema: Array.isArray(version.variable_schema)
      ? (version.variable_schema as PromptVariable[])
      : []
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
