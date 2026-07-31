"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  EllipsisVertical,
  FileDown,
  LayoutList,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  Trash2
} from "lucide-react";
import { deleteErrorAnalysisReport, discardPromptProposalDraft } from "@/app/actions";
import { PromptVNextDiffWorkspace } from "@/components/prompt-vnext-diff-workspace";
import { Badge, ButtonLink, Card, EmptyState } from "@/components/ui";
import { errorAnalysisSchema, type ErrorAnalysisResponse } from "@/lib/ai/schemas";
import { projectPath } from "@/lib/data";
import {
  resolveErrorAnalysisWorkflow,
  type ErrorAnalysisWorkflowState,
  type WorkflowStepState
} from "@/lib/error-analysis-workflow";
import { promptProposalResponseSchema } from "@/lib/prompt-proposal-drafts";
import type { ErrorAnalysisReport, PromptProposalResponse, PromptVersion, SavedPromptVersion } from "@/lib/types";

type InitialDraftError = {
  draftId: string | null;
  kind: "unavailable" | "invalid";
  message: string;
};

export function ReportsWorkspace({
  workspaceSlug,
  projectId,
  exportUrl,
  reports,
  activePrompt,
  promptVersions,
  initialDraft,
  initialDraftError,
  initialSavedVersion
}: {
  workspaceSlug: string;
  projectId: string;
  exportUrl: string;
  reports: ErrorAnalysisReport[];
  activePrompt: Pick<PromptVersion, "id" | "version_number" | "is_active"> | null;
  promptVersions: Array<Pick<PromptVersion, "id" | "version_number" | "is_active">>;
  initialDraft: PromptProposalResponse | null;
  initialDraftError: InitialDraftError | null;
  initialSavedVersion: SavedPromptVersion | null;
}) {
  const router = useRouter();
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [proposalError, setProposalError] = useState<string | null>(null);
  const [draft, setDraft] = useState<PromptProposalResponse | null>(initialDraft);
  const [draftLoadError, setDraftLoadError] = useState<InitialDraftError | null>(initialDraftError);
  const [savedVersion, setSavedVersion] = useState<SavedPromptVersion | null>(initialSavedVersion);
  const [savePending, setSavePending] = useState(false);
  const [analysisPending, startAnalysisTransition] = useTransition();
  const [proposalPending, startProposalTransition] = useTransition();
  const [analysisExpanded, setAnalysisExpanded] = useState(false);
  const analysisToggleRef = useRef<HTMLButtonElement | null>(null);
  const analysisSummaryRef = useRef<HTMLDivElement | null>(null);
  const proposalInFlightRef = useRef(false);
  const [invalidDraftDiscardPending, startInvalidDraftDiscardTransition] = useTransition();
  const [runAnalysisDialogOpen, setRunAnalysisDialogOpen] = useState(false);
  const runAnalysisOpenerRef = useRef<HTMLButtonElement | null>(null);
  const [openMenuReportId, setOpenMenuReportId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ErrorAnalysisReport | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletePending, startDeleteTransition] = useTransition();
  const deleteOpenerRef = useRef<HTMLButtonElement | null>(null);
  const deleteInFlightRef = useRef(false);
  const historyHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const completionHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);

  useEffect(() => {
    setDraft(initialDraft);
    setDraftLoadError(initialDraftError);
    setSavedVersion(initialSavedVersion);
  }, [initialDraft, initialDraftError, initialSavedVersion]);

  function summarize() {
    if (analysisPending) return;
    setAnalysisError(null);
    startAnalysisTransition(async () => {
      try {
        const res = await fetch("/api/ai/error-analysis", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workspace_slug: workspaceSlug, project_id: projectId })
        });
        const json = await res.json();
        if (!res.ok) setAnalysisError(json.error || "Could not summarize error analysis.");
        else router.refresh();
      } catch {
        setAnalysisError("Could not summarize Error Analysis. Check your connection and try again.");
      }
    });
  }

  function createPrompt() {
    if (proposalPending || proposalInFlightRef.current) return;
    proposalInFlightRef.current = true;
    setProposalError(null);
    startProposalTransition(async () => {
      try {
        const res = await fetch("/api/ai/create-prompt-version", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workspace_slug: workspaceSlug, project_id: projectId })
        });
        const json = await res.json();
        if (!res.ok) setProposalError(json.error || "Could not generate the Prompt Proposal.");
        else {
          const parsed = promptProposalResponseSchema.safeParse(json);
          if (!parsed.success) {
            setProposalError("The Prompt Proposal was saved, but its response could not be validated. Refresh the page to restore it.");
            router.refresh();
            return;
          }
          setAnalysisExpanded(false);
          setDraftLoadError(null);
          setDraft(parsed.data);
        }
      } catch {
        setProposalError("Could not generate the Prompt Proposal. Check your connection and try again.");
      } finally {
        proposalInFlightRef.current = false;
      }
    });
  }

  function requestNewAnalysis(opener: HTMLButtonElement) {
    if (analysisPending) return;
    runAnalysisOpenerRef.current = opener;
    setRunAnalysisDialogOpen(true);
  }

  function collapseAnalysis() {
    setAnalysisExpanded(false);
    requestAnimationFrame(() => {
      const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      analysisSummaryRef.current?.scrollIntoView({ behavior, block: "start" });
      analysisToggleRef.current?.focus({ preventScroll: true });
    });
  }

  function closeRunAnalysisDialog() {
    if (analysisPending) return;
    setRunAnalysisDialogOpen(false);
    requestAnimationFrame(() => runAnalysisOpenerRef.current?.focus());
  }

  function confirmNewAnalysis() {
    if (analysisPending) return;
    setRunAnalysisDialogOpen(false);
    summarize();
  }

  function requestDelete(report: ErrorAnalysisReport, opener: HTMLButtonElement) {
    deleteOpenerRef.current = opener;
    setOpenMenuReportId(null);
    setDeleteError(null);
    setDeleteTarget(report);
  }

  function closeDeleteDialog() {
    if (deletePending || deleteInFlightRef.current) return;
    setDeleteTarget(null);
    setDeleteError(null);
    requestAnimationFrame(() => deleteOpenerRef.current?.focus());
  }

  function confirmDelete() {
    if (!deleteTarget || deletePending || deleteInFlightRef.current) return;
    deleteInFlightRef.current = true;
    setDeleteError(null);
    const formData = new FormData();
    formData.set("workspace_slug", workspaceSlug);
    formData.set("project_id", projectId);
    formData.set("report_id", deleteTarget.id);

    startDeleteTransition(async () => {
      try {
        await deleteErrorAnalysisReport(formData);
        if (draft?.source_report.id === deleteTarget.id) {
          setAnalysisExpanded(false);
          setDraft(null);
        }
        setDeleteTarget(null);
        setOpenMenuReportId(null);
        router.refresh();
        requestAnimationFrame(() => historyHeadingRef.current?.focus());
      } catch {
        setDeleteError("Report could not be deleted. It may already have been removed. Refresh the page and try again.");
      } finally {
        deleteInFlightRef.current = false;
      }
    });
  }

  const promptVersionById = new Map(promptVersions.map((prompt) => [prompt.id, prompt]));
  const latest = activePrompt
    ? reports.find((report) => report.prompt_version_id === activePrompt.id && !report.is_stale)
    : undefined;
  const invalidDraftPendingResolution = draftLoadError?.kind === "invalid";
  const proposalWorkspaceActive = proposalPending || Boolean(draft) || invalidDraftPendingResolution;
  const workflowState = resolveErrorAnalysisWorkflow({
    hasReport: Boolean(latest),
    analysisPending,
    proposalPending,
    hasDraft: Boolean(draft && !draft.is_stale),
    invalidDraftPendingResolution,
    savePending,
    hasSavedVersion: Boolean(savedVersion)
  });
  const showPromptProposalAction = Boolean(activePrompt && latest)
    && !analysisPending
    && !proposalWorkspaceActive
    && !draftLoadError
    && !savedVersion
    && !savePending;
  const sourceReport = draft
    ? reports.find((report) => report.id === draft.source_report.id) ?? latest
    : latest;
  const historyReports = latest ? reports.filter((report) => report.id !== latest.id) : reports;
  const latestStructuredSummary = latest ? errorAnalysisSchema.safeParse(latest.summary) : null;

  function discardInvalidDraft() {
    if (!draftLoadError?.draftId || invalidDraftDiscardPending) return;
    setProposalError(null);
    const formData = new FormData();
    formData.set("workspace_slug", workspaceSlug);
    formData.set("project_id", projectId);
    formData.set("draft_id", draftLoadError.draftId);
    startInvalidDraftDiscardTransition(async () => {
      try {
        await discardPromptProposalDraft(formData);
        setDraftLoadError(null);
        router.refresh();
      } catch {
        setProposalError("The unusable Prompt Proposal could not be discarded. Refresh the page and try again.");
      }
    });
  }

  return (
    <>
      <div className={`space-y-5 ${showPromptProposalAction ? "pb-48 sm:pb-32" : "pb-4"}`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-guard-primary">Evaluation workspace</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-guard-ink sm:text-3xl">Error Analysis</h1>
            <p className="mt-2 text-sm leading-6 text-guard-muted">
              Identify recurring failures, understand root causes, and strengthen the active prompt.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={(event) => {
                if (latest) requestNewAnalysis(event.currentTarget);
                else summarize();
              }}
              disabled={analysisPending || !activePrompt || proposalPending || savePending}
              className="focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-guard-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-guard-primaryHover disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <RefreshCw aria-hidden="true" className={`h-4 w-4 ${analysisPending ? "animate-spin motion-reduce:animate-none" : ""}`} />
              {analysisPending
                ? latest ? "Running New Analysis…" : "Running Error Analysis…"
                : latest ? "Run New Analysis" : "Run Error Analysis"}
            </button>
            <HeaderActionsMenu exportUrl={exportUrl} open={headerMenuOpen} onOpenChange={setHeaderMenuOpen} />
          </div>
        </div>

        <ErrorAnalysisProgress state={workflowState} />

        {!activePrompt ? (
          <Card className="border-guard-primaryLine bg-guard-primarySoft/50">
            <EmptyState title="Activate a Prompt Version">Choose an active Prompt Version before running Error Analysis or creating a Prompt Proposal.</EmptyState>
          </Card>
        ) : null}

        {analysisError ? <p role="alert" className="rounded-md border border-guard-red/30 bg-guard-red/10 p-3 text-sm text-guard-red">{analysisError}</p> : null}

        {savedVersion && !analysisPending ? (
          <CompletedWorkflowCard
            savedVersion={savedVersion}
            promptsHref={projectPath(workspaceSlug, projectId, "/prompts")}
            headingRef={completionHeadingRef}
            onRunNewAnalysis={requestNewAnalysis}
          />
        ) : !proposalWorkspaceActive ? (
          <>
            {proposalError ? <p role="alert" className="rounded-md border border-guard-red/30 bg-guard-red/10 p-3 text-sm text-guard-red">{proposalError}</p> : null}
            <div>
              {analysisPending
                ? <Card><AnalysisGenerationState /></Card>
                : latest
                  ? (
                    <div className="space-y-4">
                      <ReportOverviewBand
                        report={latest}
                        promptVersion={activePrompt?.version_number}
                        summary={latestStructuredSummary?.success ? latestStructuredSummary.data : null}
                      />
                      {latestStructuredSummary?.success ? <ReportSectionNav summary={latestStructuredSummary.data} /> : null}
                      <ReportBlock report={latest} />
                    </div>
                  )
                  : (
                    <Card>
                      <EmptyState title={activePrompt ? `No current report for Prompt v${activePrompt.version_number}` : "No active Prompt Version"}>
                        {activePrompt ? "Run error analysis after completing human reviews for this Prompt Version." : "Activate a Prompt Version to begin."}
                      </EmptyState>
                    </Card>
                  )}
            </div>
          </>
        ) : (
          <>
            <div ref={analysisSummaryRef}>
              <AnalysisSummaryCard
                report={sourceReport}
                fallbackSummary={draft?.source_report.summary}
                expanded={analysisExpanded}
                reportSectionId="full-error-analysis"
                toggleRef={analysisToggleRef}
                onToggle={() => setAnalysisExpanded((current) => !current)}
              />
            </div>
            {analysisExpanded && sourceReport ? (
              <Card className="p-0">
                <section id="full-error-analysis" aria-labelledby="full-error-analysis-heading">
                  <header className="sticky top-4 z-20 flex flex-col gap-3 rounded-t-xl border-b border-guard-line bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <div>
                      <h2 id="full-error-analysis-heading" className="font-semibold text-guard-ink">Full analysis</h2>
                      <p className="mt-1 text-sm text-guard-muted">Review the findings used to create this prompt proposal.</p>
                    </div>
                    <button
                      type="button"
                      onClick={collapseAnalysis}
                      className="focus-ring inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-primaryHover hover:bg-guard-primarySoft"
                    >
                      Collapse analysis
                      <ChevronUp aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </header>
                  <div className="p-4 sm:p-5">
                    <ReportBlock report={sourceReport} />
                    <div className="mt-5 flex justify-end border-t border-guard-line pt-5">
                      <button
                        type="button"
                        onClick={collapseAnalysis}
                        className="focus-ring inline-flex items-center justify-center gap-2 rounded-lg border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-text hover:bg-guard-surfaceMuted"
                      >
                        Collapse full analysis
                        <ChevronUp aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </section>
              </Card>
            ) : null}
            {proposalError ? <p role="alert" className="rounded-md border border-guard-red/30 bg-guard-red/10 p-3 text-sm text-guard-red">{proposalError}</p> : null}
            {proposalPending ? <ProposalGenerationState /> : null}
            {draft ? (
              <>
                {draft.is_stale ? (
                  <Card className="border-amber-200 bg-guard-amberSoft/50">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm leading-6 text-guard-amber">{latest ? "A current Error Analysis is available. Create a fresh proposal to replace this stale draft." : "Evaluation evidence changed for this Prompt Version. Run Error Analysis before creating a new proposal."}</p>
                      <button type="button" onClick={latest ? createPrompt : summarize} disabled={analysisPending || proposalPending || !activePrompt} className="focus-ring shrink-0 rounded-lg bg-guard-primary px-4 py-2 text-sm font-semibold text-white hover:bg-guard-primaryHover disabled:bg-slate-300">{latest ? "Create Fresh Proposal" : "Run Error Analysis"}</button>
                    </div>
                  </Card>
                ) : null}
                <PromptVNextDiffWorkspace
                  data={draft}
                  workspaceSlug={workspaceSlug}
                  projectId={projectId}
                  onSavingChange={setSavePending}
                  onProposalSaved={(newSavedVersion) => {
                    setAnalysisExpanded(false);
                    setDraft(null);
                    setSavedVersion(newSavedVersion);
                    requestAnimationFrame(() => completionHeadingRef.current?.focus());
                  }}
                  onProposalRemoved={() => {
                    setAnalysisExpanded(false);
                    setDraft(null);
                  }}
                />
              </>
            ) : null}
          </>
        )}

      {draftLoadError ? (
        <Card className="border-red-200 bg-guard-redSoft">
          <div role="alert">
            <h2 className="font-semibold text-guard-red">
              {draftLoadError.kind === "invalid" ? "Saved Prompt Proposal unavailable" : "Prompt Proposal storage unavailable"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-guard-red">{draftLoadError.message}</p>
          </div>
          {draftLoadError.kind === "invalid" && draftLoadError.draftId ? (
            <button
              type="button"
              onClick={discardInvalidDraft}
              disabled={invalidDraftDiscardPending}
              className="focus-ring mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-guard-red hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              {invalidDraftDiscardPending ? "Discardingâ€¦" : "Discard unusable proposal"}
            </button>
          ) : null}
        </Card>
      ) : null}

      <div>
        <Card className="p-0">
          <div className="border-b border-guard-line px-4 py-4 sm:px-5">
            <h2 ref={historyHeadingRef} tabIndex={-1} className="text-base font-semibold text-guard-ink">Report History</h2>
            <p className="mt-1 text-xs text-guard-muted">Older analyses for this workspace.</p>
          </div>
          <div className="divide-y divide-guard-line">
            {historyReports.length ? historyReports.map((report) => {
              const sourcePrompt = report.prompt_version_id ? promptVersionById.get(report.prompt_version_id) : null;
              return (
                <HistoryReportRow
                  key={report.id}
                  report={report}
                  promptLabel={sourcePrompt ? `Prompt v${sourcePrompt.version_number}` : report.prompt_version_id ? "Prompt unknown" : "Legacy report"}
                  actions={(
                    <ReportActions
                      open={openMenuReportId === report.id}
                      onToggle={() => setOpenMenuReportId((current) => current === report.id ? null : report.id)}
                      onClose={() => setOpenMenuReportId(null)}
                      onDelete={(opener) => requestDelete(report, opener)}
                    />
                  )}
                />
              );
            }) : <p className="px-5 py-5 text-sm text-guard-muted">No previous reports yet.</p>}
          </div>
        </Card>
      </div>
      </div>

      {showPromptProposalAction ? (
        <div
          role="group"
          aria-label="Prompt proposal action"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-xl border border-guard-line bg-white/95 p-3 shadow-floating backdrop-blur-sm sm:p-4"
        >
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span aria-hidden="true" className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-guard-primarySoft text-guard-primary sm:flex">
                <Sparkles className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-guard-ink">Ready to create the next prompt?</p>
                <p className="mt-0.5 hidden text-xs text-guard-muted sm:block">Turn these findings into a reviewable proposal.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={createPrompt}
              disabled={proposalPending}
              className="focus-ring inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-guard-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-guard-primaryHover disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-auto"
            >
              <Sparkles aria-hidden="true" className="h-4 w-4" />
              Create Prompt Proposal
            </button>
          </div>
        </div>
      ) : null}

      {runAnalysisDialogOpen ? (
        <RunAnalysisDialog
          pending={analysisPending}
          onCancel={closeRunAnalysisDialog}
          onConfirm={confirmNewAnalysis}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteReportDialog
          pending={deletePending}
          error={deleteError}
          onCancel={closeDeleteDialog}
          onConfirm={confirmDelete}
        />
      ) : null}
    </>
  );
}

const workflowStatusText: Record<WorkflowStepState, string> = {
  completed: "Completed",
  ready: "Ready",
  inProgress: "In progress",
  upcoming: "Upcoming"
};

function HeaderActionsMenu({
  exportUrl,
  open,
  onOpenChange
}: {
  exportUrl: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const exportRef = useRef<HTMLAnchorElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;

    function closeAndRestoreFocus() {
      onOpenChange(false);
      requestAnimationFrame(() => triggerRef.current?.focus());
    }

    function onDocumentClick(event: MouseEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) closeAndRestoreFocus();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeAndRestoreFocus();
    }

    document.addEventListener("click", onDocumentClick);
    document.addEventListener("keydown", onKeyDown);
    requestAnimationFrame(() => exportRef.current?.focus());
    return () => {
      document.removeEventListener("click", onDocumentClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(event) => {
          event.stopPropagation();
          onOpenChange(!open);
        }}
        className="focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-guard-lineStrong bg-white px-3.5 py-2 text-sm font-semibold text-guard-text transition hover:border-guard-primaryLine hover:bg-guard-primarySoft"
      >
        <EllipsisVertical aria-hidden="true" className="h-4 w-4" />
        More
        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <div id={menuId} role="menu" className="absolute right-0 top-full z-40 mt-2 w-44 rounded-lg border border-guard-line bg-white p-1.5 shadow-floating">
          <a
            ref={exportRef}
            href={exportUrl}
            role="menuitem"
            onClick={() => onOpenChange(false)}
            className="focus-ring flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-guard-text transition hover:bg-guard-primarySoft hover:text-guard-primaryHover"
          >
            <FileDown aria-hidden="true" className="h-4 w-4" />
            Export CSV
          </a>
        </div>
      ) : null}
    </div>
  );
}

function ReportOverviewBand({
  report,
  promptVersion,
  summary
}: {
  report: ErrorAnalysisReport;
  promptVersion?: number;
  summary: ErrorAnalysisResponse | null;
}) {
  return (
    <section aria-label="Report overview" className="rounded-xl border border-guard-primaryLine/80 bg-white px-4 py-3 shadow-sm sm:px-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-guard-text">
        <Badge tone="primary">{promptVersion ? `Prompt v${promptVersion}` : "Prompt unknown"}</Badge>
        <Badge tone="good">Current</Badge>
        <span className="hidden h-5 w-px bg-guard-line sm:block" aria-hidden="true" />
        <span className="inline-flex items-center gap-2 text-guard-muted">
          <CalendarDays aria-hidden="true" className="h-4 w-4" />
          {formatReportDate(report.created_at)}
        </span>
        {summary ? (
          <>
            <span className="hidden h-5 w-px bg-guard-line sm:block" aria-hidden="true" />
            <span className="inline-flex items-center gap-2">
              <LayoutList aria-hidden="true" className="h-4 w-4 text-guard-muted" />
              {summary.executive_summary.analyzed_test_case_count} cases analyzed
            </span>
            <span className="hidden h-5 w-px bg-guard-line sm:block" aria-hidden="true" />
            <span className={summary.executive_summary.high_severity_pattern_count ? "inline-flex items-center gap-2 font-medium text-guard-red" : "inline-flex items-center gap-2 text-guard-muted"}>
              <AlertTriangle aria-hidden="true" className="h-4 w-4" />
              {summary.executive_summary.high_severity_pattern_count} high severity
            </span>
          </>
        ) : null}
      </div>
    </section>
  );
}

function ReportSectionNav({ summary }: { summary: ErrorAnalysisResponse }) {
  const [activeSection, setActiveSection] = useState("report-summary");
  const items = [
    ["Summary", "report-summary", undefined],
    ["Failure Patterns", "failure-patterns", summary.failure_patterns.length],
    ["Prompt Changes", "prompt-changes", summary.recommended_prompt_changes.length],
    ["Evidence", "evidence-examples", summary.evidence_examples.length]
  ] as const;

  return (
    <nav aria-label="Report sections" className="-mx-1 overflow-x-auto border-b border-guard-line px-1">
      <div className="flex min-w-max gap-1">
        {items.map(([label, id, count]) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={activeSection === id ? "location" : undefined}
            onClick={() => setActiveSection(id)}
            className={`focus-ring inline-flex min-h-11 items-center gap-2 rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium transition ${
              activeSection === id
                ? "border-guard-primary bg-guard-primarySoft/70 text-guard-primaryHover"
                : "border-transparent text-guard-muted hover:border-guard-primaryLine hover:bg-white hover:text-guard-ink"
            }`}
          >
            {label}
            {count === undefined ? null : <span className="rounded-full bg-white px-1.5 py-0.5 text-[11px] text-guard-muted">{count}</span>}
          </a>
        ))}
      </div>
    </nav>
  );
}

function HistoryReportRow({
  report,
  promptLabel,
  actions
}: {
  report: ErrorAnalysisReport;
  promptLabel: string;
  actions: ReactNode;
}) {
  const parsed = errorAnalysisSchema.safeParse(report.summary);
  const highSeverity = parsed.success ? parsed.data.executive_summary.high_severity_pattern_count : null;
  const analyzed = parsed.success ? parsed.data.executive_summary.analyzed_test_case_count : null;

  return (
    <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 px-4 py-1 sm:px-5">
      <details className="group min-w-0">
        <summary className="focus-ring flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-md py-2 text-sm marker:hidden [&::-webkit-details-marker]:hidden">
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-guard-muted transition group-open:rotate-180 motion-reduce:transition-none" />
          <span className="font-semibold text-guard-ink">{promptLabel}</span>
          <Badge tone={report.is_stale ? "average" : "good"}>{report.is_stale ? "Stale" : "Current"}</Badge>
          <span className="text-xs text-guard-muted">{formatReportDate(report.created_at)}</span>
          {analyzed === null ? null : <span className="text-xs text-guard-muted">{analyzed} analyzed</span>}
          {highSeverity === null ? null : (
            <Badge tone={highSeverity ? "bad" : "neutral"}>{highSeverity} high severity</Badge>
          )}
        </summary>
        <div className="pb-4 pl-7">
          <ReportBlock report={report} compact />
        </div>
      </details>
      <div className="pt-2">{actions}</div>
    </div>
  );
}

function ErrorAnalysisProgress({ state }: { state: ErrorAnalysisWorkflowState }) {
  const steps: Array<{ label: string; state: WorkflowStepState }> = [
    { label: "Run analysis", state: state.analysis },
    { label: "Review proposal", state: state.proposal },
    { label: "Save next version", state: state.save }
  ];

  return (
    <nav aria-label="Error Analysis workflow" className="rounded-xl border border-guard-line bg-white px-4 py-4 shadow-card sm:px-6">
      <ol className="flex flex-col md:flex-row">
        {steps.map((step, index) => (
          <li
            key={step.label}
            aria-current={step.state === "ready" || step.state === "inProgress" ? "step" : undefined}
            className="relative flex min-w-0 items-start gap-3 pb-5 last:pb-0 md:block md:flex-1 md:pb-0"
          >
            <span
              aria-hidden="true"
              className={
                step.state === "completed"
                  ? "relative z-[1] flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-guard-primary text-white"
                  : step.state === "ready"
                    ? "relative z-[1] flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-guard-primary bg-guard-primarySoft font-semibold text-guard-primary"
                    : step.state === "inProgress"
                      ? "relative z-[1] flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-guard-primary font-semibold text-white"
                    : "relative z-[1] flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-guard-lineStrong bg-white font-semibold text-guard-muted"
              }
            >
              {step.state === "completed" ? <Check aria-hidden="true" className="h-5 w-5" /> : index + 1}
            </span>
            <span className="min-w-0 md:mt-3 md:block md:pr-6">
              <span className="block text-sm font-semibold text-guard-ink">{index + 1}. {step.label}</span>
              <span className={step.state === "ready" || step.state === "inProgress" ? "block text-xs font-medium text-guard-primary" : "block text-xs text-guard-muted"}>
                {workflowStatusText[step.state]}
              </span>
            </span>
            {index < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className={`absolute bottom-0 left-[1.0625rem] top-9 border-l-2 md:bottom-auto md:left-9 md:right-0 md:top-[1.0625rem] md:border-l-0 md:border-t-2 ${
                  step.state === "completed" && steps[index + 1].state !== "upcoming"
                    ? "border-guard-primary"
                    : "border-guard-lineStrong"
                }`}
              />
            ) : null}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function CompletedWorkflowCard({
  savedVersion,
  promptsHref,
  headingRef,
  onRunNewAnalysis
}: {
  savedVersion: SavedPromptVersion;
  promptsHref: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onRunNewAnalysis: (opener: HTMLButtonElement) => void;
}) {
  return (
    <Card className="border-guard-primaryLine bg-guard-primarySoft/40">
      <section role="status" aria-live="polite" aria-labelledby="completed-workflow-heading">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-guard-greenSoft text-guard-green">
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              ref={headingRef}
              id="completed-workflow-heading"
              tabIndex={-1}
              className="focus-ring rounded-sm text-xl font-semibold tracking-tight text-guard-ink"
            >
              Prompt version v{savedVersion.versionNumber} created
            </h2>
            <p className="mt-2 text-sm leading-6 text-guard-text">
              The proposed system prompt was successfully saved as v{savedVersion.versionNumber}. It is currently inactive until you activate it.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <ButtonLink href={promptsHref}>Go to Prompt Versions</ButtonLink>
              <button
                type="button"
                onClick={(event) => onRunNewAnalysis(event.currentTarget)}
                className="focus-ring inline-flex items-center justify-center gap-2 rounded-md border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-primaryHover hover:border-guard-primaryLine hover:bg-guard-primarySoft"
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                Run New Analysis
              </button>
            </div>
          </div>
        </div>
      </section>
    </Card>
  );
}

function AnalysisSummaryCard({
  report,
  fallbackSummary,
  expanded,
  reportSectionId,
  toggleRef,
  onToggle
}: {
  report?: ErrorAnalysisReport;
  fallbackSummary?: unknown;
  expanded: boolean;
  reportSectionId: string;
  toggleRef: React.RefObject<HTMLButtonElement | null>;
  onToggle: () => void;
}) {
  const summary = report?.summary ?? fallbackSummary;
  const parsed = errorAnalysisSchema.safeParse(summary);
  const overview = parsed.success
    ? parsed.data.executive_summary.overview
    : isLegacySummary(summary)
      ? summary.top_failure_patterns[0] || summary.most_severe_mistakes[0] || "Legacy Error Analysis report."
      : "The source Error Analysis remains available for review.";
  const highestPriorityPattern = parsed.success
    ? parsed.data.failure_patterns.find((pattern) => pattern.pattern_id === parsed.data.executive_summary.highest_priority_pattern_id)?.title
      ?? (parsed.data.executive_summary.highest_priority_pattern_id ? formatIdentifier(parsed.data.executive_summary.highest_priority_pattern_id) : "None")
    : "Not available";

  return (
    <Card className="p-4 sm:p-5">
      <div className="grid gap-5 xl:grid-cols-[13rem_minmax(0,1fr)_minmax(30rem,0.9fr)] xl:items-center">
        <div className="flex items-start gap-3 xl:border-r xl:border-guard-line xl:pr-5">
          <span className="rounded-lg bg-guard-primarySoft p-2 text-guard-primary">
            <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-semibold text-guard-ink">Analysis complete</h2>
            <p className="mt-1 text-xs text-guard-muted">{report ? new Date(report.created_at).toLocaleString() : "Source report"}</p>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-guard-muted">Executive summary</p>
          <p className="mt-1 line-clamp-2 text-sm leading-6 text-guard-text">{overview}</p>
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={expanded}
            aria-controls={reportSectionId}
            onClick={onToggle}
            disabled={!report}
            className="focus-ring mt-2 inline-flex items-center gap-1.5 rounded-md text-sm font-semibold text-guard-primary hover:text-guard-primaryHover disabled:cursor-not-allowed disabled:text-guard-muted"
          >
            {expanded ? "Hide full analysis" : "View full analysis"}
            {expanded
              ? <ChevronUp aria-hidden="true" className="h-4 w-4" />
              : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <SummaryMetric label="Failure cases analyzed" value={parsed.success ? String(parsed.data.executive_summary.analyzed_test_case_count) : "—"} />
          <SummaryMetric label="High-severity patterns" value={parsed.success ? String(parsed.data.executive_summary.high_severity_pattern_count) : "—"} tone={parsed.success && parsed.data.executive_summary.high_severity_pattern_count ? "danger" : "neutral"} />
          <SummaryMetric label="Highest-priority pattern" value={highestPriorityPattern} />
        </div>
      </div>
    </Card>
  );
}

function ProposalGenerationState() {
  return (
    <Card className="border-guard-primaryLine bg-guard-surfaceMuted">
      <GenerationStateContent
        title="Generating Prompt Proposal…"
        description="Grounding changes in the latest reviewed failures and current prompt."
      />
    </Card>
  );
}

function AnalysisGenerationState() {
  return (
    <div className="rounded-xl border border-guard-primaryLine bg-guard-surfaceMuted px-4 sm:px-6">
      <GenerationStateContent
        title="Generating Error Analysis…"
        description="Reviewing failed and average test cases to identify patterns and root causes."
        headingLevel="h3"
      />
    </div>
  );
}

function GenerationStateContent({
  title,
  description,
  headingLevel: Heading = "h2"
}: {
  title: string;
  description: string;
  headingLevel?: "h2" | "h3";
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex flex-col items-center py-8 text-center">
      <span className="rounded-full bg-white p-3 text-guard-primary shadow-card">
        <LoaderCircle aria-hidden="true" className="h-6 w-6 animate-spin motion-reduce:animate-none" />
      </span>
      <Heading className="mt-4 text-lg font-semibold text-guard-ink">{title}</Heading>
      <p className="mt-2 text-sm text-guard-muted">{description}</p>
      <div aria-hidden="true" className="mt-6 h-2 w-full max-w-lg overflow-hidden rounded-full bg-white">
        <div className="starter-progress-indicator h-full w-1/3 rounded-full bg-guard-primary" />
      </div>
    </div>
  );
}

function ReportHeader({ createdAt, badge, actions }: { createdAt: string; badge?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <p className="text-xs text-slate-500">{new Date(createdAt).toLocaleString()}</p>
        {badge}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
  );
}

function ReportActions({ open, onToggle, onClose, onDelete }: {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onDelete: (opener: HTMLButtonElement) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuItemRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) onClose();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
      triggerRef.current?.focus();
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    requestAnimationFrame(() => menuItemRef.current?.focus());
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Open report actions"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={onToggle}
        className="focus-ring rounded-md p-1.5 text-guard-muted transition hover:bg-white hover:text-guard-primary"
      >
        <EllipsisVertical aria-hidden="true" className="h-4 w-4" />
      </button>
      {open ? (
        <div id={menuId} role="menu" className="absolute right-0 top-full z-20 mt-1 w-40 rounded-lg border border-guard-line bg-white p-1 shadow-floating">
          <button
            ref={menuItemRef}
            type="button"
            role="menuitem"
            onClick={() => {
              if (triggerRef.current) onDelete(triggerRef.current);
            }}
            className="focus-ring flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-guard-red transition hover:bg-guard-redSoft"
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" />
            Delete report
          </button>
        </div>
      ) : null}
    </div>
  );
}

function RunAnalysisDialog({ pending, onCancel, onConfirm }: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !pending) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-guard-line bg-white p-0 text-guard-text shadow-floating backdrop:bg-slate-950/25"
    >
      <div className="p-6">
        <h2 id={titleId} className="text-xl font-semibold tracking-tight text-guard-ink">Run a new error analysis?</h2>
        <div id={descriptionId} className="mt-2 space-y-2 text-sm leading-6 text-guard-muted">
          <p>LaunchGuard will analyze the latest human-reviewed test cases and create a new report. Your existing reports will remain available under Previous reports.</p>
          <p>Prompt recommendations may change if human reviews or evaluation results have changed.</p>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            disabled={pending}
            className="focus-ring rounded-lg border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-text hover:bg-guard-surfaceMuted disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="focus-ring inline-flex items-center justify-center gap-2 rounded-lg bg-guard-primary px-4 py-2 text-sm font-semibold text-white hover:bg-guard-primaryHover disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Run New Analysis
          </button>
        </div>
      </div>
    </dialog>
  );
}

function DeleteReportDialog({ pending, error, onCancel, onConfirm }: {
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !pending) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-guard-line bg-white p-0 text-guard-text shadow-floating backdrop:bg-slate-950/25"
    >
      <div className="p-6">
        <h2 id={titleId} className="text-xl font-semibold tracking-tight text-guard-ink">Delete this report?</h2>
        <p id={descriptionId} className="mt-2 text-sm leading-6 text-guard-muted">
          This report will be permanently removed. This will not delete any test cases, human reviews, evaluation criteria, generated outputs, or prompt versions.
        </p>
        {error ? <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-guard-redSoft p-3 text-sm text-guard-red">{error}</p> : null}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" autoFocus onClick={onCancel} disabled={pending} className="focus-ring rounded-lg border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-text hover:bg-guard-surfaceMuted disabled:cursor-not-allowed disabled:opacity-50">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} disabled={pending} className="focus-ring inline-flex items-center gap-2 rounded-lg bg-guard-red px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60">
            <Trash2 aria-hidden="true" className="h-4 w-4" />
            {pending ? "Deleting..." : "Delete report"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function ReportBlock({ report, compact = false, actions }: { report: ErrorAnalysisReport; compact?: boolean; actions?: ReactNode }) {
  const parsedSummary = errorAnalysisSchema.safeParse(report.summary);
  if (parsedSummary.success) {
    return <StructuredReportBlock createdAt={report.created_at} summary={parsedSummary.data} compact={compact} actions={actions} />;
  }
  if (isLegacySummary(report.summary)) {
    return <LegacyReportBlock createdAt={report.created_at} summary={report.summary} compact={compact} actions={actions} />;
  }

  return (
    <div className="rounded-lg border border-guard-line bg-guard-surfaceMuted p-4">
      <ReportHeader createdAt={report.created_at} actions={actions} />
      <div className="mt-3 rounded-lg border border-dashed border-guard-lineStrong bg-white p-4">
        <p className="text-sm font-semibold text-guard-ink">This report uses an unsupported format</p>
        <p className="mt-1 text-sm text-guard-muted">Generate a new Error Analysis report to view structured findings.</p>
      </div>
    </div>
  );
}

type Severity = ErrorAnalysisResponse["failure_patterns"][number]["severity"];
type Priority = ErrorAnalysisResponse["recommended_prompt_changes"][number]["priority"];

function StructuredReportBlock({ createdAt, summary, compact, actions }: { createdAt: string; summary: ErrorAnalysisResponse; compact: boolean; actions?: ReactNode }) {
  const [showAllPatterns, setShowAllPatterns] = useState(false);
  const patterns = [...summary.failure_patterns].sort((left, right) =>
    severityRank[left.severity] - severityRank[right.severity]
    || right.affected_test_case_count - left.affected_test_case_count
  );
  const patternTitles = new Map(summary.failure_patterns.map((pattern) => [pattern.pattern_id, pattern.title]));

  if (compact) {
    return (
      <div className="rounded-lg border border-guard-line bg-guard-surfaceMuted/60 p-4">
        <ReportHeader createdAt={createdAt} actions={actions} />
        <p className="mt-3 line-clamp-3 text-sm leading-6 text-guard-text">{summary.executive_summary.overview}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone="primary">{summary.executive_summary.analyzed_test_case_count} analyzed</Badge>
          <Badge tone={summary.executive_summary.high_severity_pattern_count ? "bad" : "neutral"}>
            {summary.executive_summary.high_severity_pattern_count} high severity
          </Badge>
        </div>
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {patterns.slice(0, 4).map((pattern, index) => (
            <div key={`${pattern.pattern_id}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-guard-line bg-white px-3 py-2">
              <p className="text-sm font-medium text-guard-ink">{pattern.title}</p>
              <div className="flex items-center gap-2">
                <SeverityBadge severity={pattern.severity} />
                <span className="text-xs text-guard-muted">{pattern.affected_test_case_count} case{pattern.affected_test_case_count === 1 ? "" : "s"}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const recommendations = [...summary.recommended_prompt_changes].sort((left, right) => priorityRank[left.priority] - priorityRank[right.priority]);

  return (
    <div className="rounded-xl border border-guard-line bg-white p-4 shadow-card sm:p-5">
      {actions ? <div className="mb-3 flex justify-end"><ReportHeader createdAt={createdAt} actions={actions} /></div> : null}
      <div className="space-y-8">
        <ExecutiveSummarySection summary={summary} />

        <section id="failure-patterns" className="scroll-mt-28 border-t border-guard-line pt-6">
          <SectionHeading
            title="Failure Patterns"
            description="Recurring issues grouped by impact and frequency."
            count={patterns.length}
          />
          <div className="mt-4 grid gap-3 xl:grid-cols-2">
            {patterns.map((pattern, index) => (
              <div key={`${pattern.pattern_id}-${index}`} hidden={!showAllPatterns && index >= 4}>
                <FailurePatternCard pattern={pattern} />
              </div>
            ))}
          </div>
          {patterns.length > 4 ? (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                aria-expanded={showAllPatterns}
                onClick={() => setShowAllPatterns((current) => !current)}
                className="focus-ring inline-flex items-center gap-2 rounded-lg border border-guard-primaryLine bg-white px-4 py-2 text-sm font-semibold text-guard-primaryHover hover:bg-guard-primarySoft"
              >
                {showAllPatterns ? "Show fewer patterns" : `View all ${patterns.length} patterns`}
                <ChevronDown aria-hidden="true" className={`h-4 w-4 transition ${showAllPatterns ? "rotate-180" : ""} motion-reduce:transition-none`} />
              </button>
            </div>
          ) : null}
        </section>

        <section id="prompt-changes" className="scroll-mt-28 border-t border-guard-line pt-6">
          <SectionHeading
            title="Recommended Prompt Changes"
            description="Targeted edits that address the highest-impact findings."
            count={recommendations.length}
          />
          <div className="mt-3 space-y-3">
            {recommendations.map((change, index) => (
              <RecommendedChangeCard key={`${change.change_id}-${index}`} change={change} patternTitles={patternTitles} />
            ))}
          </div>
        </section>

        <section id="evidence-examples" className="scroll-mt-28 border-t border-guard-line pt-6">
          <SectionHeading
            title="Evidence Examples"
            description="Reviewed test cases that ground these findings."
            count={summary.evidence_examples.length}
          />
          <div className="mt-3 space-y-3">
            {summary.evidence_examples.map((example, index) => (
              <EvidenceExampleCard key={`${example.test_case_id}-${index}`} example={example} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function ExecutiveSummarySection({ summary }: { summary: ErrorAnalysisResponse }) {
  const executiveSummary = summary.executive_summary;
  return (
    <section id="report-summary" className="scroll-mt-28 rounded-xl border border-guard-line bg-guard-surfaceMuted/45 p-4 sm:p-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(25rem,0.85fr)] lg:items-center">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-guard-primarySoft text-guard-primary">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="text-base font-semibold text-guard-ink sm:text-lg">Executive Summary</h2>
          </div>
          <p className="mt-3 text-sm leading-6 text-guard-text">{executiveSummary.overview}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <SummaryMetric label="Failure cases" value={String(executiveSummary.analyzed_test_case_count)} />
          <SummaryMetric label="High severity" value={String(executiveSummary.high_severity_pattern_count)} tone={executiveSummary.high_severity_pattern_count ? "danger" : "neutral"} />
          <SummaryMetric label="Total patterns" value={String(summary.failure_patterns.length)} tone="warning" />
        </div>
      </div>
    </section>
  );
}

function SectionHeading({ title, description, count }: { title: string; description: string; count?: number }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-guard-ink sm:text-lg">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-guard-muted sm:text-sm">{description}</p>
      </div>
      {count === undefined ? null : <Badge tone="primary">{count}</Badge>}
    </div>
  );
}

function SummaryMetric({ label, value, tone = "neutral" }: { label: string; value: string; tone?: "neutral" | "danger" | "warning" }) {
  const surface = tone === "danger"
    ? "border-red-200 bg-guard-redSoft/55"
    : tone === "warning"
      ? "border-amber-200 bg-guard-amberSoft/55"
      : "border-guard-primaryLine/60 bg-white";
  const labelTone = tone === "danger" ? "text-guard-red" : tone === "warning" ? "text-guard-amber" : "text-guard-muted";
  return (
    <div className={`min-w-0 rounded-lg border p-3 ${surface}`}>
      <p className={`text-xs font-medium ${labelTone}`}>{label}</p>
      <p className="mt-1 break-words text-lg font-semibold leading-6 text-guard-ink">{value}</p>
    </div>
  );
}

function FailurePatternCard({ pattern }: { pattern: ErrorAnalysisResponse["failure_patterns"][number] }) {
  return (
    <article className={`h-full rounded-lg border bg-white p-4 ${
      pattern.severity === "high" ? "border-red-200" : pattern.severity === "medium" ? "border-amber-200" : "border-guard-line"
    }`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="min-w-0 flex-1 font-semibold leading-6 text-guard-ink">{pattern.title}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={pattern.severity} />
          <Badge tone="neutral">{pattern.affected_test_case_count} affected case{pattern.affected_test_case_count === 1 ? "" : "s"}</Badge>
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <LabeledText label="What happened">{pattern.what_happened}</LabeledText>
        <LabeledText label="Likely root cause">{pattern.likely_root_cause}</LabeledText>
      </div>
      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-guard-muted">Affected criteria</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {pattern.affected_criteria.map((criterion, index) => <Badge key={`${criterion}-${index}`} tone="primary">{criterion}</Badge>)}
        </div>
      </div>
    </article>
  );
}

function RecommendedChangeCard({ change, patternTitles }: {
  change: ErrorAnalysisResponse["recommended_prompt_changes"][number];
  patternTitles: Map<string, string>;
}) {
  return (
    <details className="group rounded-lg border border-guard-line bg-white">
      <summary className="focus-ring grid cursor-pointer list-none gap-3 rounded-lg p-4 marker:hidden sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold leading-6 text-guard-ink">{change.recommendation}</h3>
            <PriorityBadge priority={change.priority} />
          </div>
          <p className="mt-1 line-clamp-2 text-sm leading-5 text-guard-muted">{change.rationale}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{capitalize(change.change_type)}</Badge>
            <span className="text-xs text-guard-muted">
              {change.related_pattern_ids.length} related pattern{change.related_pattern_ids.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 justify-self-start text-sm font-semibold text-guard-primary sm:justify-self-end">
          <span className="group-open:hidden">View details</span>
          <span className="hidden group-open:inline">Hide details</span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 transition group-open:rotate-180 motion-reduce:transition-none" />
        </span>
      </summary>
      <div className="border-t border-guard-line px-4 pb-4 pt-4">
        <LabeledText label="Full rationale">{change.rationale}</LabeledText>
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-guard-muted">Related patterns</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {change.related_pattern_ids.map((patternId, index) => (
              <Badge key={`${patternId}-${index}`} tone="primary">{patternTitles.get(patternId) || formatIdentifier(patternId)}</Badge>
            ))}
          </div>
        </div>
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-guard-muted">Exact prompt instruction</p>
          <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-guard-primaryLine bg-guard-primarySoft/45 p-4 font-mono text-xs leading-5 text-guard-ink [overflow-wrap:anywhere]">{change.exact_prompt_instruction}</pre>
        </div>
      </div>
    </details>
  );
}

function EvidenceExampleCard({ example }: { example: ErrorAnalysisResponse["evidence_examples"][number] }) {
  const worstRating = example.failed_criteria.some((criterion) => criterion.rating === "Bad") ? "Bad" : "Average";
  return (
    <details className="group rounded-lg border border-guard-line bg-white">
      <summary className="focus-ring flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-3 marker:hidden [&::-webkit-details-marker]:hidden">
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-guard-muted transition group-open:rotate-180 motion-reduce:transition-none" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-guard-ink">Test case {compactId(example.test_case_id)}</span>
            <Badge tone={worstRating === "Bad" ? "bad" : "average"}>{worstRating}</Badge>
            <span className="text-xs text-guard-muted">{example.failed_criteria.length} failed criteria</span>
          </span>
          <span className="mt-1 block truncate text-xs text-guard-muted">{example.user_input}</span>
        </span>
        <span className="hidden text-xs font-semibold text-guard-primary sm:block">View evidence</span>
      </summary>
      <div className="border-t border-guard-line p-4">
      <div className="grid gap-4 md:grid-cols-2">
        <LabeledText label="User input">{example.user_input}</LabeledText>
        <LabeledText label="Relevant AI output">{example.ai_output_excerpt}</LabeledText>
      </div>
      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-guard-muted">Failed criteria</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {example.failed_criteria.map((criterion, index) => (
            <Badge key={`${criterion.criterion_name}-${index}`} tone={criterion.rating === "Bad" ? "bad" : "average"}>
              {criterion.criterion_name} · {criterion.rating}
            </Badge>
          ))}
        </div>
      </div>
      {example.human_notes ? <LabeledText className="mt-4" label="Human notes">{example.human_notes}</LabeledText> : null}
      <LabeledText className="mt-4" label="Why it failed">{example.why_it_failed}</LabeledText>
      </div>
    </details>
  );
}

function LabeledText({ label, children, className = "" }: { label: string; children: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-xs font-semibold uppercase tracking-wide text-guard-muted">{label}</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-guard-text">{children}</p>
    </div>
  );
}

function SeverityBadge({ severity }: { severity: Severity }) {
  return <Badge tone={severity === "high" ? "bad" : severity === "medium" ? "average" : "neutral"}>{capitalize(severity)} severity</Badge>;
}

function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge tone={priority === "high" ? "bad" : priority === "medium" ? "average" : "neutral"}>{capitalize(priority)} priority</Badge>;
}

type LegacyExample = { user_input: string; output_issue: string };
type LegacySummary = {
  top_failure_patterns: string[];
  most_severe_mistakes: string[];
  likely_root_causes: string[];
  suggested_prompt_improvements: string[];
  recommended_rules_to_add: string[];
  problematic_examples: LegacyExample[];
};

const legacySections: Array<{ key: Exclude<keyof LegacySummary, "problematic_examples">; label: string }> = [
  { key: "top_failure_patterns", label: "Top failure patterns" },
  { key: "most_severe_mistakes", label: "Most severe mistakes" },
  { key: "likely_root_causes", label: "Likely root causes" },
  { key: "suggested_prompt_improvements", label: "Suggested prompt improvements" },
  { key: "recommended_rules_to_add", label: "Recommended rules to add" }
];

function LegacyReportBlock({ createdAt, summary, compact, actions }: { createdAt: string; summary: LegacySummary; compact: boolean; actions?: ReactNode }) {
  return (
    <div className="rounded-lg border border-guard-line bg-guard-surfaceMuted p-4">
      <ReportHeader createdAt={createdAt} badge={<Badge tone="neutral">Legacy format</Badge>} actions={actions} />
      <div className={`mt-4 grid gap-4 ${compact ? "md:grid-cols-2" : ""}`}>
        {legacySections.map(({ key, label }) => (
          <section key={key}>
            <h3 className="text-sm font-semibold text-guard-ink">{label}</h3>
            {summary[key].length ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-guard-text">
                {summary[key].map((item, index) => <li key={index}>{item}</li>)}
              </ul>
            ) : <p className="mt-2 text-sm text-guard-muted">No findings recorded.</p>}
          </section>
        ))}
      </div>
      {summary.problematic_examples.length ? (
        <section className="mt-4">
          <h3 className="text-sm font-semibold text-guard-ink">Problematic examples</h3>
          <div className={`mt-2 grid gap-3 ${compact ? "md:grid-cols-2" : ""}`}>
            {summary.problematic_examples.map((example, index) => (
              <div key={index} className="rounded-md border border-guard-line bg-white p-3">
                <LabeledText label="User input">{example.user_input}</LabeledText>
                <LabeledText className="mt-3" label="Output issue">{example.output_issue}</LabeledText>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function isLegacySummary(value: unknown): value is LegacySummary {
  if (!isRecord(value)) return false;
  const stringSectionsAreValid = legacySections.every(({ key }) => isStringArray(value[key]));
  return stringSectionsAreValid
    && Array.isArray(value.problematic_examples)
    && value.problematic_examples.every((example) =>
      isRecord(example) && typeof example.user_input === "string" && typeof example.output_issue === "string"
    );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

const severityRank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
const priorityRank: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatReportDate(value: string) {
  const date = new Date(value);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(date);
}

function formatIdentifier(value: string) {
  return value.replaceAll("_", " ");
}

function compactId(value: string) {
  return value.length > 12 ? `${value.slice(0, 8)}…` : value;
}
