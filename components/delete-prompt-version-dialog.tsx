"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deletePromptVersion } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import type { DeletePromptVersionState, PromptVersionHistorySummary } from "@/lib/types";
import { cn } from "@/lib/utils";

const initialState: DeletePromptVersionState = { status: "idle" };

function countLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}

export function DeletePromptVersionDialog({
  workspaceSlug,
  projectId,
  versionId,
  versionNumber,
  history,
  triggerClassName
}: {
  workspaceSlug: string;
  projectId: string;
  versionId: string;
  versionNumber: number;
  history: PromptVersionHistorySummary;
  triggerClassName?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const router = useRouter();
  const [state, formAction, pending] = useActionState(deletePromptVersion, initialState);
  const evaluated = history.hasHistory;
  const impactItems = [
    [history.affectedTestCaseCount, countLabel(history.affectedTestCaseCount, "affected test case")],
    [history.evaluationRunCount, countLabel(history.evaluationRunCount, "evaluation run")],
    [history.generatedOutputCount, countLabel(history.generatedOutputCount, "generated output")],
    [history.reviewedOutputCount, countLabel(history.reviewedOutputCount, "human review")],
    [history.ratingCount, countLabel(history.ratingCount, "criterion rating")],
    [history.errorAnalysisReportCount, countLabel(history.errorAnalysisReportCount, "Error Analysis report")],
    [history.promptProposalDraftCount, countLabel(history.promptProposalDraftCount, "Prompt Proposal draft")]
  ].filter(([count]) => Number(count) > 0);

  useEffect(() => {
    if (state.status !== "success") return;
    dialogRef.current?.close();
    router.refresh();
  }, [router, state]);

  const closeDialog = () => {
    if (!pending) dialogRef.current?.close();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialogRef.current?.showModal();
          window.requestAnimationFrame(() => {
            dialogRef.current?.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
          });
        }}
        aria-label={`Delete Prompt Version v${versionNumber}`}
        className={cn(
          "focus-ring inline-flex items-center justify-center gap-2 rounded-md bg-guard-red px-4 py-2 text-sm font-semibold text-white transition hover:bg-guard-red/80",
          triggerClassName
        )}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        Delete
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={pending}
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-guard-line bg-white p-0 text-left text-guard-text shadow-floating backdrop:bg-slate-900/35 backdrop:backdrop-blur-sm"
      >
        <div className="p-5 sm:p-6">
          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-full bg-guard-red/15 text-guard-red">
            <Trash2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 id={titleId} className="text-xl font-semibold text-guard-ink">
            {evaluated
              ? `Delete Prompt Version v${versionNumber} and its evaluation history?`
              : `Delete Prompt Version v${versionNumber}?`}
          </h2>
          <p id={descriptionId} className="mt-2 text-sm leading-6 text-guard-muted">
            {evaluated
              ? "This permanently deletes this Prompt Version and the evaluation data created with it. This action cannot be undone."
              : "This unused draft will be permanently deleted. This action cannot be undone."}
          </p>

          {evaluated ? (
            <>
              <ul className="mt-4 space-y-1.5 rounded-lg border border-red-100 bg-red-50/60 px-4 py-3 text-sm text-guard-text">
                {impactItems.map(([, label]) => (
                  <li key={String(label)}>{label}</li>
                ))}
              </ul>
              <p className="mt-4 text-sm font-medium leading-6 text-guard-text">
                Golden Dataset test cases, Evaluation Criteria, and all other Prompt Versions will be kept.
              </p>
              {history.derivedVersionCount > 0 ? (
                <p className="mt-2 text-sm leading-6 text-guard-muted">
                  Later Prompt Versions derived from this version will remain, but their source-version link will be removed.
                </p>
              ) : null}
            </>
          ) : null}

          {state.status === "error" ? (
            <p
              role="alert"
              aria-live="assertive"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-guard-red"
            >
              {state.message}
            </p>
          ) : null}

          <form action={formAction} className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
            <input type="hidden" name="workspace_slug" value={workspaceSlug} />
            <input type="hidden" name="project_id" value={projectId} />
            <input type="hidden" name="id" value={versionId} />
            <button
              type="button"
              data-initial-focus
              disabled={pending}
              onClick={closeDialog}
              className="focus-ring inline-flex items-center justify-center rounded-lg border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-text transition hover:bg-guard-surfaceMuted"
            >
              Cancel
            </button>
            <SubmitButton className="!bg-guard-red !text-white hover:!bg-guard-red/80" pendingText="Deleting...">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {evaluated ? "Delete version and history" : "Delete version"}
            </SubmitButton>
          </form>
        </div>
      </dialog>
    </>
  );
}
