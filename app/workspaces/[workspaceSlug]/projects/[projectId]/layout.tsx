import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { notFound } from "next/navigation";
import { ProjectNav } from "@/components/project-nav";
import { getWorkspaceProject } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function ProjectLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceSlug: string; projectId: string }>;
}) {
  const { workspaceSlug, projectId } = await params;
  const supabase = await createClient();
  const context = await getWorkspaceProject(supabase, workspaceSlug, projectId);
  if (!context) notFound();

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-5">
        <ol className="flex min-w-0 items-center gap-2 text-xs font-medium text-guard-muted">
          <li>
            <Link
              href="/"
              aria-label="Home"
              className="focus-ring rounded p-1 hover:text-guard-primary"
            >
              <Home aria-hidden="true" className="h-4 w-4" />
            </Link>
          </li>

          <li aria-hidden="true">
            <ChevronRight className="h-3.5 w-3.5" />
          </li>

          <li>
            <Link
              href="/workspaces"
              className="focus-ring rounded px-1 py-0.5 hover:text-guard-primary"
            >
              Workspaces
            </Link>
          </li>

          <li aria-hidden="true">
            <ChevronRight className="h-3.5 w-3.5" />
          </li>

          <li className="min-w-0">
            <Link
              href={`/workspaces/${workspaceSlug}`}
              className="focus-ring block max-w-48 truncate rounded px-1 py-0.5 hover:text-guard-primary sm:max-w-72"
              title={context.workspace.name}
            >
              {context.workspace.name}
            </Link>
          </li>

          <li aria-hidden="true">
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </li>

          <li
            aria-current="page"
            className="min-w-0 truncate text-guard-text"
            title={context.project.name}
          >
            {context.project.name}
          </li>
        </ol>
      </nav>
      <ProjectNav workspaceSlug={workspaceSlug} projectId={projectId} />
      {children}
    </div>
  );
}
