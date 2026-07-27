"use client";

import Link from "next/link";
import {
  Braces,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Pencil,
  Star,
  Trash2
} from "lucide-react";
import { activatePromptVersion, duplicatePromptVersion } from "@/app/actions";
import { DeletePromptVersionDialog } from "@/components/delete-prompt-version-dialog";
import { PromptPreviewDialog } from "@/components/prompt-preview-dialog";
import { SubmitButton } from "@/components/submit-button";
import { projectPath } from "@/lib/data";
import type { PromptVariable, PromptVersionHistorySummary } from "@/lib/types";
import { cn } from "@/lib/utils";

export type PromptVersionSummary = {
  id: string;
  version_number: number;
  system_prompt: string;
  model_used: string;
  notes: string | null;
  is_active: boolean;
  variable_schema: PromptVariable[];
  created_at: string;
  history: PromptVersionHistorySummary;
};

function formatTimestamp(timestamp: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC"
  }).format(new Date(timestamp));
}

const secondaryActionClass =
  "!w-full !rounded-md !border !border-guard-lineStrong !bg-white !px-3 !py-2 !text-guard-text hover:!border-guard-primaryLine hover:!bg-guard-primarySoft hover:!text-guard-primaryHover";

export function PromptVersionCard({
  projectId,
  version,
  workspaceSlug
}: {
  projectId: string;
  version: PromptVersionSummary;
  workspaceSlug: string;
}) {
  const variableCount = version.variable_schema.length;
  const deleteExplanation = "Activate another Prompt Version before deleting this version.";
  const status = version.is_active ? "Active" : version.history.hasHistory ? "Evaluated" : "Draft";

  return (
    <article
      className={cn(
        "grid min-w-0 gap-5 rounded-xl border bg-guard-surface p-4 shadow-card lg:grid-cols-[minmax(15rem,0.85fr)_minmax(20rem,1.45fr)_12.5rem] lg:items-stretch",
        version.is_active
          ? "border-guard-primary bg-gradient-to-br from-white to-guard-primarySoft/30 shadow-[0_10px_34px_rgba(109,61,245,0.12)]"
          : "border-guard-line"
      )}
    >
      <div className="flex min-w-0 gap-3">
        {version.is_active ? (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-guard-primaryLine bg-guard-primarySoft text-guard-primary">
            <Star aria-hidden="true" className="h-5 w-5 fill-current" />
          </span>
        ) : (
          <span className="hidden h-11 w-11 shrink-0 lg:block" aria-hidden="true" />
        )}

        <div className="min-w-0 flex-1">
          {version.is_active ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-guard-greenSoft px-2.5 py-1 text-xs font-semibold text-guard-green">
              <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
              Active Version
            </span>
          ) : null}

          <div className={cn("flex flex-wrap items-center gap-2", version.is_active ? "mt-3" : "")}>
            <h2 className="text-lg font-semibold text-guard-ink">
              Prompt Version v{version.version_number}
            </h2>
            <span
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-medium",
                version.is_active
                  ? "border-green-200 bg-guard-greenSoft text-guard-green"
                  : version.history.hasHistory
                    ? "border-violet-200 bg-violet-50 text-violet-700"
                  : "border-guard-lineStrong bg-slate-100 text-slate-700"
              )}
              title={version.history.hasHistory && !version.is_active
                ? "Inactive prompt version with evaluation history."
                : undefined}
            >
              {status}
              {version.history.hasHistory && !version.is_active ? (
                <span className="sr-only">. Inactive prompt version with evaluation history.</span>
              ) : null}
            </span>
            <span className="rounded-full border border-guard-primaryLine bg-guard-primarySoft px-2.5 py-1 text-xs font-medium text-guard-primaryHover">
              {version.model_used}
            </span>
          </div>

          <p className="mt-2 text-sm leading-5 text-guard-text">
            {version.notes || "No change summary provided."}
          </p>

          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-guard-muted">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock aria-hidden="true" className="h-4 w-4" />
              <span>Created </span>
              <time dateTime={version.created_at}>{formatTimestamp(version.created_at)}</time>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Braces aria-hidden="true" className="h-4 w-4" />
              {variableCount} variable{variableCount === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      </div>

      <div className="relative min-w-0 rounded-lg border border-guard-line bg-guard-surfaceMuted px-4 pb-11 pt-4">
        <pre
          className="max-h-[4.5rem] overflow-hidden whitespace-pre-wrap break-words font-mono text-sm leading-6 text-guard-ink"
          aria-label={`Prompt preview for version ${version.version_number}`}
        >
          {version.system_prompt}
        </pre>
        <div className="absolute bottom-2 right-2">
          <PromptPreviewDialog
            isActive={version.is_active}
            model={version.model_used}
            prompt={version.system_prompt}
            versionNumber={version.version_number}
          />
        </div>
      </div>

      <div className="grid content-start gap-2 sm:grid-cols-2 lg:grid-cols-1">
        <Link
          href={projectPath(workspaceSlug, projectId, `/prompts/${version.id}/edit`)}
          className="focus-ring inline-flex items-center justify-center gap-2 rounded-md border border-guard-primaryLine bg-white px-3 py-2 text-sm font-semibold text-guard-primary transition hover:bg-guard-primarySoft"
        >
          <Pencil aria-hidden="true" className="h-4 w-4" />
          Edit
        </Link>

        <form action={duplicatePromptVersion}>
          <input type="hidden" name="workspace_slug" value={workspaceSlug} />
          <input type="hidden" name="project_id" value={projectId} />
          <input type="hidden" name="id" value={version.id} />
          <SubmitButton className={secondaryActionClass} pendingText="Duplicating...">
            <Copy aria-hidden="true" className="h-4 w-4" />
            Duplicate
          </SubmitButton>
        </form>

        {version.is_active ? (
          <button
            type="button"
            disabled
            title={deleteExplanation}
            aria-label={`Delete Prompt Version v${version.version_number}. ${deleteExplanation}`}
            className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-md border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-guard-red/55"
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" />
            Delete
          </button>
        ) : (
          <DeletePromptVersionDialog
            workspaceSlug={workspaceSlug}
            projectId={projectId}
            versionId={version.id}
            versionNumber={version.version_number}
            history={version.history}
            triggerClassName="!w-full !rounded-md !border !border-red-200 !bg-white !px-3 !py-2 !text-guard-red hover:!bg-guard-redSoft"
          />
        )}

        {version.is_active ? (
          <div
            role="status"
            aria-label="Active prompt version"
            className="flex min-h-10 items-center justify-between gap-3 rounded-md border border-green-200 bg-guard-greenSoft px-3 py-2 text-sm font-semibold text-guard-green"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
              Active
            </span>
            <span aria-hidden="true" className="flex h-5 w-9 items-center justify-end rounded-full bg-guard-primary p-0.5">
              <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
            </span>
          </div>
        ) : (
          <form action={activatePromptVersion}>
            <input type="hidden" name="workspace_slug" value={workspaceSlug} />
            <input type="hidden" name="project_id" value={projectId} />
            <input type="hidden" name="id" value={version.id} />
            <SubmitButton className="!w-full !rounded-md !px-3 !py-2" pendingText="Activating...">
              <Check aria-hidden="true" className="h-4 w-4" />
              Mark Active
            </SubmitButton>
          </form>
        )}
      </div>
    </article>
  );
}
