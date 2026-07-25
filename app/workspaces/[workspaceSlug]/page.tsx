import Link from "next/link";
import {
  BriefcaseBusiness,
  ChevronRight,
  ClipboardCheck,
  Code2,
  GitBranch,
  Home
} from "lucide-react";
import { notFound } from "next/navigation";
import { WorkspaceProjectsDirectory } from "@/components/workspace-projects-directory";
import { WorkspaceProjectsHeroIllustration } from "@/components/workspace-projects-hero-illustration";
import type { WorkspaceProjectViewModel } from "@/components/workspace-project-card";
import { getWorkspace } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC"
});

export default async function WorkspacePage({ params }: { params: Promise<{ workspaceSlug: string }> }) {
  const { workspaceSlug } = await params;
  const supabase = await createClient();
  const workspace = await getWorkspace(supabase, workspaceSlug);
  if (!workspace) notFound();

  const [{ data: projects, error }, { count: trashCount, error: trashCountError }] = await Promise.all([
    supabase
      .from("projects")
      .select("*, test_cases(id, status), prompt_versions(id)")
      .eq("workspace_id", workspace.id)
      .is("trashed_at", null)
      .order("updated_at", { ascending: false }),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id)
      .not("trashed_at", "is", null)
  ]);
  if (error) throw error;
  if (trashCountError) throw trashCountError;

  let totalTestCases = 0;
  let totalPromptVersions = 0;
  let totalReviewed = 0;

  const projectModels: WorkspaceProjectViewModel[] = (projects ?? []).map((project) => {
    const testCases = project.test_cases ?? [];
    const promptVersions = project.prompt_versions ?? [];
    const reviewedCount = testCases.reduce(
      (count: number, testCase: { status: string }) => count + (testCase.status === "reviewed" ? 1 : 0),
      0
    );

    totalTestCases += testCases.length;
    totalPromptVersions += promptVersions.length;
    totalReviewed += reviewedCount;

    return {
      id: project.id,
      name: project.name,
      productType: project.product_type || "AI product",
      goal: project.goal || "",
      description: project.description || "",
      displayDescription: project.goal || project.description || "Structured AI evaluation project.",
      updatedAt: project.updated_at,
      updatedLabel: dateFormatter.format(new Date(project.updated_at)),
      promptVersionCount: promptVersions.length,
      testCaseCount: testCases.length,
      reviewedCount
    };
  });

  const reviewCompletion = totalTestCases === 0 ? 0 : Math.round((totalReviewed / totalTestCases) * 100);
  const summary = [
    {
      label: "AI Projects",
      value: projectModels.length,
      detail: "Active projects",
      icon: BriefcaseBusiness
    },
    {
      label: "Test Cases",
      value: totalTestCases,
      detail: "Across all projects",
      icon: Code2
    },
    {
      label: "Prompt Versions",
      value: totalPromptVersions,
      detail: "Across all projects",
      icon: GitBranch
    }
  ];

  return (
    <div className="mx-auto max-w-[1680px]">
      <section>
        <nav aria-label="Breadcrumb" className="mb-5">
          <ol className="flex min-w-0 items-center gap-2 text-xs font-medium text-guard-muted">
            <li>
              <Link href="/" aria-label="Home" className="focus-ring rounded p-1 hover:text-guard-primary">
                <Home aria-hidden="true" className="h-4 w-4" />
              </Link>
            </li>
            <li aria-hidden="true"><ChevronRight className="h-3.5 w-3.5" /></li>
            <li>
              <Link href="/workspaces" className="focus-ring rounded px-1 py-0.5 hover:text-guard-primary">
                Workspaces
              </Link>
            </li>
            <li aria-hidden="true"><ChevronRight className="h-3.5 w-3.5" /></li>
            <li aria-current="page" className="min-w-0 truncate text-guard-text">{workspace.name}</li>
          </ol>
        </nav>

        <div className="flex min-h-44 items-center justify-between gap-8">
          <div className="max-w-3xl">
            <h1 className="break-words text-4xl font-semibold tracking-[-0.035em] text-guard-ink sm:text-5xl">
              {workspace.name}
            </h1>
            <p className="mt-4 text-sm leading-6 text-guard-text sm:text-base">
              {workspace.description || "A public workspace for collaborative AI prompt evaluation."}
            </p>
          </div>
          <WorkspaceProjectsHeroIllustration />
        </div>
      </section>

      <section aria-label="Workspace project summary" className="mt-7 overflow-hidden rounded-xl border border-guard-line bg-guard-surface shadow-card">
        <dl className="grid sm:grid-cols-2 lg:grid-cols-4">
          {summary.map(({ label, value, detail, icon: Icon }, index) => (
            <div
              key={label}
              className={`flex items-center gap-4 p-5 sm:p-6 ${
                index > 0 ? "border-t border-guard-line sm:border-t-0 sm:[&:nth-child(2n)]:border-l lg:border-l" : ""
              } ${index > 1 ? "sm:border-t lg:border-t-0" : ""}`}
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-guard-primarySoft text-guard-primary">
                <Icon aria-hidden="true" className="h-6 w-6" />
              </span>
              <div>
                <dt className="text-xs font-semibold text-guard-muted">{label}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight text-guard-ink">{value}</dd>
                <p className="mt-0.5 text-xs text-guard-muted">{detail}</p>
              </div>
            </div>
          ))}

          <div className="flex items-center gap-4 border-t border-guard-line p-5 sm:border-l sm:p-6 lg:border-t-0">
            <span
              aria-hidden="true"
              className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#6d3df5 ${reviewCompletion * 3.6}deg, #eeeafe 0deg)`
              }}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-guard-surface text-xs font-semibold text-guard-primary">
                {reviewCompletion}%
              </span>
            </span>
            <div>
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-guard-muted">
                <ClipboardCheck aria-hidden="true" className="h-3.5 w-3.5 text-guard-primary" />
                Review Completion
              </dt>
              <dd className="mt-1 text-2xl font-semibold tracking-tight text-guard-ink">{reviewCompletion}%</dd>
              <p className="mt-0.5 text-xs text-guard-muted">{totalReviewed} reviewed test cases</p>
            </div>
          </div>
        </dl>
      </section>

      <div className="mt-4">
        <WorkspaceProjectsDirectory
          workspaceSlug={workspace.slug}
          projects={projectModels}
          trashCount={trashCount ?? 0}
        />
      </div>
    </div>
  );
}
