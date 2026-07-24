import Link from "next/link";
import { CircleCheck, Code2, GitBranch } from "lucide-react";
import { MoveProjectToTrashDialog } from "@/components/move-project-to-trash-dialog";

export type WorkspaceProjectViewModel = {
  id: string;
  name: string;
  productType: string;
  goal: string;
  description: string;
  displayDescription: string;
  updatedAt: string;
  updatedLabel: string;
  promptVersionCount: number;
  testCaseCount: number;
  reviewedCount: number;
};

function countLabel(value: number, singular: string, plural: string) {
  return `${value} ${value === 1 ? singular : plural}`;
}

export function WorkspaceProjectCard({
  workspaceSlug,
  project
}: {
  workspaceSlug: string;
  project: WorkspaceProjectViewModel;
}) {
  const metrics = [
    {
      label: countLabel(project.promptVersionCount, "prompt version", "prompt versions"),
      value: project.promptVersionCount,
      icon: GitBranch
    },
    {
      label: countLabel(project.testCaseCount, "test case", "test cases"),
      value: project.testCaseCount,
      icon: Code2
    },
    {
      label: `${project.reviewedCount} reviewed`,
      value: project.reviewedCount,
      icon: CircleCheck
    }
  ];

  return (
    <article className="group relative flex min-h-64 flex-col rounded-xl border border-guard-line bg-guard-surface p-4 shadow-card transition duration-200 motion-reduce:transition-none hover:-translate-y-0.5 hover:border-guard-primaryLine hover:shadow-floating motion-reduce:hover:translate-y-0 sm:p-5">
      <div className="absolute right-4 top-4 z-30 sm:right-5 sm:top-5">
        <MoveProjectToTrashDialog
          workspaceSlug={workspaceSlug}
          projectId={project.id}
          projectName={project.name}
          triggerVariant="icon"
        />
      </div>

      <Link
        href={`/workspaces/${workspaceSlug}/projects/${project.id}`}
        aria-label={`Open ${project.name}`}
        className="focus-ring -m-1 flex min-h-0 flex-1 flex-col rounded-lg p-1 pr-12"
      >
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:justify-between sm:gap-8">
          <div className="min-w-0 flex-1">
            <span
              title={project.productType}
              className="inline-flex max-w-full truncate rounded-full border border-guard-primaryLine bg-guard-primarySoft px-2.5 py-1 text-xs font-medium text-guard-primaryHover"
            >
              {project.productType}
            </span>
            <h2 className="mt-3 break-words text-lg font-semibold tracking-tight text-guard-ink">
              {project.name}
            </h2>
            <p className="mt-1.5 line-clamp-2 min-h-10 text-sm leading-5 text-guard-muted">
              {project.displayDescription}
            </p>
          </div>

          <dl className="min-w-0 shrink-0 border-guard-line sm:w-40 sm:border-l sm:pl-4">
            <dt className="text-xs text-guard-muted">Last activity</dt>
            <dd className="mt-1 text-sm font-semibold leading-5 tabular-nums text-guard-ink">{project.updatedLabel}</dd>
          </dl>
        </div>

        <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-guard-line pt-4">
          {metrics.map(({ label, value, icon: Icon }, index) => (
            <div key={label} className={index > 0 ? "border-l border-guard-line pl-3" : ""}>
              <dt className="flex min-w-0 items-center gap-1.5 text-[11px] leading-4 text-guard-muted sm:text-xs">
                <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-guard-primary" />
                <span className="truncate">{label.replace(/^\d+\s/, "")}</span>
              </dt>
              <dd className="mt-1 text-sm font-semibold text-guard-ink">
                <span aria-hidden="true">{value}</span>
                <span className="sr-only">{label}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Link>
    </article>
  );
}
