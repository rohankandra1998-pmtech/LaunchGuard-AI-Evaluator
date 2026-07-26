import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  CirclePlus,
  ClipboardCheck,
  Database,
  FilePlus2,
  ListChecks,
  Play,
  Sparkles,
  UsersRound
} from "lucide-react";
import { ProjectActionsMenu } from "@/components/project-actions-menu";
import { ProjectDescriptionCard } from "@/components/project-description-card";
import { projectPath } from "@/lib/data";
import type { ProjectOverviewAction, ProjectOverviewState } from "@/lib/project-overview";
import type { Project } from "@/lib/types";

function overviewActionHref(workspaceSlug: string, projectId: string, action: ProjectOverviewAction) {
  const suffixes: Record<ProjectOverviewAction, string> = {
    "prompt-versions": "/prompts",
    "evaluation-criteria": "/criteria",
    "add-test-cases": "/dataset?action=add-test-case",
    "run-outputs": "/dataset?action=run-outputs",
    "continue-review": "/dataset?action=review",
    "error-analysis": "/reports"
  };
  return projectPath(workspaceSlug, projectId, suffixes[action]);
}

function ProjectOverviewIllustration() {
  return (
    <div
      aria-hidden="true"
      className="relative hidden h-28 w-72 shrink-0 items-center justify-center xl:flex"
    >
      <Sparkles className="absolute left-2 top-8 h-5 w-5 text-guard-primary/60" />
      <Sparkles className="absolute right-6 top-2 h-4 w-4 text-guard-primary" />
      <div className="absolute inset-x-8 bottom-2 h-7 rounded-full bg-guard-primarySoft/70 blur-xl" />
      <div className="relative mr-3 flex h-20 w-20 -rotate-2 items-center justify-center rounded-xl border border-guard-primaryLine bg-white text-guard-primary shadow-card">
        <BarChart3 className="h-9 w-9" />
      </div>
      <div className="relative flex h-24 w-20 rotate-2 flex-col gap-2 rounded-xl border border-guard-primaryLine bg-white p-3 shadow-card">
        <span className="h-1.5 w-9 rounded-full bg-guard-primary" />
        <span className="mt-1 flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-guard-primary" />
          <span className="h-1.5 flex-1 rounded-full bg-guard-primarySoft" />
        </span>
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-guard-primary" />
          <span className="h-1.5 flex-1 rounded-full bg-guard-primarySoft" />
        </span>
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-guard-primary" />
          <span className="h-1.5 flex-1 rounded-full bg-guard-primarySoft" />
        </span>
      </div>
    </div>
  );
}

function ProjectOverviewHero({
  project,
  projectId,
  workspaceSlug
}: {
  project: Project;
  projectId: string;
  workspaceSlug: string;
}) {
  return (
    <section className="grid min-w-0 gap-6 py-1 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-guard-primary sm:text-sm">
          {project.product_type || "AI project"}
        </p>
        <h1 className="mt-2 break-words text-3xl font-semibold tracking-[-0.03em] text-guard-ink sm:text-4xl">
          {project.name}
        </h1>
        <p className="mt-2 max-w-4xl whitespace-pre-line break-words text-sm leading-6 text-guard-text">
          {project.goal || "Build a structured human evaluation loop before launch."}
        </p>
      </div>

      <div className="flex min-w-0 items-center gap-3 lg:justify-end">
        <ProjectOverviewIllustration />
        <ProjectActionsMenu
          workspaceSlug={workspaceSlug}
          projectId={projectId}
          projectName={project.name}
        />
        <Link
          href={projectPath(workspaceSlug, projectId, "/dataset?action=run-outputs")}
          className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-guard-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-guard-primaryHover"
        >
          <Sparkles aria-hidden="true" className="h-4 w-4" />
          <span>Run AI Outputs</span>
        </Link>
      </div>
    </section>
  );
}

function ProjectProgressBanner({
  projectId,
  state,
  workspaceSlug
}: {
  projectId: string;
  state: ProjectOverviewState;
  workspaceSlug: string;
}) {
  const activePromptDetail = state.activePrompt
    ? `Active prompt version: v${state.activePrompt.version_number}`
    : "No active prompt selected";

  return (
    <section
      aria-labelledby="project-progress-title"
      className="mt-6 grid gap-5 rounded-xl border border-guard-primaryLine bg-guard-surfaceMuted px-5 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.8fr)_auto] lg:items-center"
    >
      <div className="flex min-w-0 items-start gap-4">
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-guard-primary text-white shadow-sm">
          <BarChart3 aria-hidden="true" className="h-5 w-5" />
          {state.completionPercentage === 100 ? (
            <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-guard-surfaceMuted bg-guard-green">
              <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
            </span>
          ) : null}
        </span>
        <div className="min-w-0">
          <h2 id="project-progress-title" className="font-semibold text-guard-ink">
            {state.progress.title}
          </h2>
          <p className="mt-1 break-words text-sm leading-5 text-guard-text">{state.progress.detail}</p>
          <p className="mt-1 text-xs font-medium text-guard-muted">{activePromptDetail}</p>
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <div
            role="progressbar"
            aria-label="Human review completion"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={state.completionPercentage}
            className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-guard-surfaceStrong"
          >
            <div
              className="h-full rounded-full bg-guard-primary"
              style={{ width: `${state.completionPercentage}%` }}
            />
          </div>
          <span className="shrink-0 text-xs font-semibold text-guard-ink">
            {state.completionPercentage}% complete
          </span>
        </div>
        <p className="mt-2 text-xs text-guard-muted">
          {state.totalTestCases
            ? `${state.reviewedCount} of ${state.totalTestCases} test cases reviewed`
            : "Review progress begins after test cases are added"}
        </p>
      </div>

      <Link
        href={overviewActionHref(workspaceSlug, projectId, state.progress.action)}
        className="focus-ring inline-flex min-h-11 items-center justify-center rounded-lg border border-guard-primary bg-white px-5 py-2.5 text-sm font-semibold text-guard-primary transition hover:bg-guard-primarySoft"
      >
        {state.progress.actionLabel}
      </Link>
    </section>
  );
}

type MetricCardProps = {
  detail: string;
  href: string;
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
};

function ProjectOverviewMetricCard({ detail, href, icon: Icon, label, value }: MetricCardProps) {
  return (
    <Link
      href={href}
      className="focus-ring group flex min-w-0 items-center gap-4 rounded-xl border border-guard-line bg-guard-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-guard-primaryLine hover:shadow-floating motion-reduce:transform-none"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-guard-primarySoft text-guard-primary">
        <Icon aria-hidden="true" className="h-6 w-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-guard-muted">{label}</span>
        <span className="mt-1 block truncate text-2xl font-semibold tracking-tight text-guard-ink">{value}</span>
        <span className="mt-1 block truncate text-xs text-guard-muted" title={detail}>{detail}</span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="h-5 w-5 shrink-0 text-guard-muted transition group-hover:text-guard-primary"
      />
    </Link>
  );
}

function ProjectOverviewMetrics({
  criteriaCount,
  projectId,
  promptCount,
  state,
  workspaceSlug
}: {
  criteriaCount: number;
  projectId: string;
  promptCount: number;
  state: ProjectOverviewState;
  workspaceSlug: string;
}) {
  const metrics: MetricCardProps[] = [
    {
      detail: state.activePrompt ? `Active v${state.activePrompt.version_number}` : "No active prompt",
      href: projectPath(workspaceSlug, projectId, "/prompts"),
      icon: ListChecks,
      label: "Prompt versions",
      value: promptCount
    },
    {
      detail: criteriaCount ? `${criteriaCount} saved in the review rubric` : "Build your review rubric",
      href: projectPath(workspaceSlug, projectId, "/criteria"),
      icon: ClipboardCheck,
      label: "Evaluation criteria",
      value: criteriaCount
    },
    {
      detail: state.totalTestCases
        ? state.outputCount
          ? `${state.outputCount} with generated outputs`
          : "Ready to generate outputs"
        : "Add your first test cases",
      href: projectPath(workspaceSlug, projectId, "/dataset"),
      icon: Database,
      label: "Golden dataset",
      value: state.totalTestCases
    },
    {
      detail: state.totalTestCases
        ? `${state.completionPercentage}% complete`
        : "No cases to review yet",
      href: projectPath(workspaceSlug, projectId, "/dataset?action=review"),
      icon: UsersRound,
      label: "Human review",
      value: state.totalTestCases ? `${state.reviewedCount}/${state.totalTestCases}` : "0"
    }
  ];

  return (
    <section aria-label="Project overview metrics" className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => <ProjectOverviewMetricCard key={metric.label} {...metric} />)}
    </section>
  );
}

function SecondaryAction({
  children,
  href,
  icon: Icon
}: {
  children: React.ReactNode;
  href: string;
  icon: LucideIcon;
}) {
  return (
    <Link
      href={href}
      className="focus-ring inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg border border-guard-lineStrong bg-white px-3 py-2 text-center text-sm font-medium text-guard-text transition hover:border-guard-primaryLine hover:bg-guard-primarySoft hover:text-guard-primaryHover"
    >
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span>{children}</span>
    </Link>
  );
}

function RecommendedNextStepCard({
  projectId,
  state,
  workspaceSlug
}: {
  projectId: string;
  state: ProjectOverviewState;
  workspaceSlug: string;
}) {
  return (
    <section
      aria-labelledby="recommended-next-step-title"
      className="h-full rounded-xl border border-guard-line bg-guard-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-guard-primarySoft text-guard-primary">
          <Sparkles aria-hidden="true" className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h2 id="recommended-next-step-title" className="text-lg font-semibold text-guard-ink">
            Recommended next step
          </h2>
          <p className="mt-2 font-semibold text-guard-text">{state.recommendation.title}</p>
          <p className="mt-1 break-words text-sm leading-6 text-guard-muted">
            {state.recommendation.description}
          </p>
        </div>
      </div>

      <Link
        href={overviewActionHref(workspaceSlug, projectId, state.recommendation.action)}
        className="focus-ring mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-guard-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-guard-primaryHover"
      >
        {state.recommendation.actionLabel}
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </Link>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <SecondaryAction
          href={projectPath(workspaceSlug, projectId, "/criteria")}
          icon={CirclePlus}
        >
          Add Evaluation Criteria
        </SecondaryAction>
        <SecondaryAction
          href={projectPath(workspaceSlug, projectId, "/dataset?action=add-test-case")}
          icon={FilePlus2}
        >
          Add test cases
        </SecondaryAction>
        <SecondaryAction
          href={projectPath(workspaceSlug, projectId, "/dataset?action=run-outputs")}
          icon={Play}
        >
          Run new outputs
        </SecondaryAction>
      </div>
    </section>
  );
}

export function ProjectOverview({
  criteriaCount,
  project,
  promptCount,
  state,
  workspaceSlug
}: {
  criteriaCount: number;
  project: Project;
  promptCount: number;
  state: ProjectOverviewState;
  workspaceSlug: string;
}) {
  return (
    <div className="mx-auto min-w-0 max-w-[1680px] pb-8">
      <ProjectOverviewHero
        project={project}
        projectId={project.id}
        workspaceSlug={workspaceSlug}
      />
      <ProjectProgressBanner
        projectId={project.id}
        state={state}
        workspaceSlug={workspaceSlug}
      />
      <ProjectOverviewMetrics
        criteriaCount={criteriaCount}
        projectId={project.id}
        promptCount={promptCount}
        state={state}
        workspaceSlug={workspaceSlug}
      />
      <div className="mt-6 grid items-stretch gap-6 xl:grid-cols-2">
        <ProjectDescriptionCard project={project} workspaceSlug={workspaceSlug} />
        <RecommendedNextStepCard
          projectId={project.id}
          state={state}
          workspaceSlug={workspaceSlug}
        />
      </div>
    </div>
  );
}
