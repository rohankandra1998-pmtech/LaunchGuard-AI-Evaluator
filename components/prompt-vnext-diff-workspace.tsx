"use client";

import { forwardRef, useMemo, useRef, useState, useTransition, type UIEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  FileText,
  ListChecks,
  Pencil,
  RotateCcw,
  Save,
  ShieldCheck,
  Target,
  Trash2,
  Users,
  X
} from "lucide-react";
import { discardPromptProposalDraft, savePromptProposalAsVersion, updatePromptProposalDraft } from "@/app/actions";
import { Badge } from "@/components/ui";
import { errorAnalysisSchema, type PromptVNextResponse } from "@/lib/ai/schemas";
import { createPromptDiff, type PromptDiffLine } from "@/lib/prompt-diff";
import type { PromptProposalResponse, SavedPromptVersion } from "@/lib/types";
import { cn } from "@/lib/utils";

type PromptVNextDiffWorkspaceProps = {
  data: PromptProposalResponse;
  workspaceSlug: string;
  projectId: string;
  onSavingChange: (saving: boolean) => void;
  onProposalSaved: (savedVersion: SavedPromptVersion) => void;
  onProposalRemoved: () => void;
};

export function PromptVNextDiffWorkspace({
  data,
  workspaceSlug,
  projectId,
  onSavingChange,
  onProposalSaved,
  onProposalRemoved
}: PromptVNextDiffWorkspaceProps) {
  const router = useRouter();
  const generatedText = data.proposal.improved_system_prompt;
  const [proposedText, setProposedText] = useState(data.current_proposed_prompt);
  const [editingText, setEditingText] = useState(data.current_proposed_prompt);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedChangeId, setSelectedChangeId] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<"before" | "after">("after");
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [editingPending, startEditingTransition] = useTransition();
  const [discardPending, startDiscardTransition] = useTransition();
  const [saving, startSaving] = useTransition();
  const editInFlight = useRef(false);
  const discardInFlight = useRef(false);
  const saveInFlight = useRef(false);
  const syncingScroll = useRef(false);
  const comparisonRef = useRef<HTMLElement>(null);
  const beforeScrollRef = useRef<HTMLDivElement>(null);
  const afterScrollRef = useRef<HTMLDivElement>(null);
  const beforeRowRefs = useRef<Array<HTMLDivElement | HTMLButtonElement | null>>([]);
  const afterRowRefs = useRef<Array<HTMLDivElement | HTMLButtonElement | null>>([]);
  const diff = useMemo(
    () => createPromptDiff(data.source_prompt.system_prompt, proposedText, data.proposal.change_annotations),
    [data.proposal.change_annotations, data.source_prompt.system_prompt, proposedText]
  );
  const structuredReport = errorAnalysisSchema.safeParse(data.source_report.summary);
  const patternTitles = structuredReport.success
    ? new Map(structuredReport.data.failure_patterns.map((pattern) => [pattern.pattern_id, pattern.title]))
    : new Map<string, string>();
  const highestPriorityPattern = structuredReport.success
    ? structuredReport.data.failure_patterns.find(
      (pattern) => pattern.pattern_id === structuredReport.data.executive_summary.highest_priority_pattern_id
    )?.title
    : undefined;
  const selectedAnnotation = data.proposal.change_annotations.find(
    (annotation) => annotation.change_id === selectedChangeId
  ) ?? null;
  const edited = proposedText !== generatedText;
  const annotationsStale = edited;
  const selectedHasMatch = selectedChangeId
    ? diff.some((line) => line.annotationIds.includes(selectedChangeId))
    : true;

  function synchronizeScroll(source: "before" | "after", event: UIEvent<HTMLDivElement>) {
    if (syncingScroll.current || isEditing || !window.matchMedia("(min-width: 768px)").matches) return;
    const target = source === "before" ? afterScrollRef.current : beforeScrollRef.current;
    if (!target) return;
    syncingScroll.current = true;
    target.scrollTop = event.currentTarget.scrollTop;
    requestAnimationFrame(() => {
      syncingScroll.current = false;
    });
  }

  function selectChange(changeId: string, scrollToMatch = false) {
    setSelectedChangeId(changeId);
    if (!scrollToMatch) return;
    const rowIndex = diff.findIndex((line) => line.annotationIds.includes(changeId));
    requestAnimationFrame(() => {
      const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      comparisonRef.current?.scrollIntoView({ behavior, block: "start" });
      if (rowIndex < 0) return;
      scrollRowIntoPane(beforeScrollRef.current, beforeRowRefs.current[rowIndex], behavior);
      scrollRowIntoPane(afterScrollRef.current, afterRowRefs.current[rowIndex], behavior);
    });
  }

  function discard() {
    if ((edited || editingText !== proposedText) && !window.confirm("Discard this proposal and your unsaved edits?")) return;
    if (discardPending || discardInFlight.current || saving || editingPending) return;
    discardInFlight.current = true;
    setPersistenceError(null);
    const formData = proposalDraftFormData(data.draft_id, workspaceSlug, projectId);
    startDiscardTransition(async () => {
      try {
        await discardPromptProposalDraft(formData);
        onProposalRemoved();
        router.refresh();
      } catch {
        setPersistenceError("The Prompt Proposal could not be discarded. Refresh the page and try again.");
      } finally {
        discardInFlight.current = false;
      }
    });
  }

  function beginEditing() {
    if (data.is_stale) {
      setPersistenceError("This proposal is stale. Run Error Analysis and create a fresh proposal before editing or saving.");
      return;
    }
    setEditingText(proposedText);
    setIsEditing(true);
    setMobilePane("after");
  }

  function cancelEditing() {
    setEditingText(proposedText);
    setIsEditing(false);
    setPersistenceError(null);
  }

  function finishEditing() {
    if (editingPending || editInFlight.current || saving || discardPending) return;
    if (!editingText.trim()) {
      setPersistenceError("The proposed system prompt cannot be empty.");
      return;
    }
    editInFlight.current = true;
    setPersistenceError(null);
    const formData = proposalDraftFormData(data.draft_id, workspaceSlug, projectId);
    formData.set("system_prompt", editingText);
    startEditingTransition(async () => {
      try {
        await updatePromptProposalDraft(formData);
        setProposedText(editingText);
        setIsEditing(false);
        router.refresh();
      } catch {
        setPersistenceError("Changes could not be saved. Check that every configured placeholder is still present, then try again.");
      } finally {
        editInFlight.current = false;
      }
    });
  }

  function save() {
    if (data.is_stale) {
      setPersistenceError("This proposal is stale. Run Error Analysis and create a fresh proposal before saving it as a Prompt Version.");
      return;
    }
    if (saving || saveInFlight.current) return;
    if (!proposedText.trim()) {
      setPersistenceError("The proposed system prompt cannot be empty.");
      return;
    }
    saveInFlight.current = true;
    onSavingChange(true);
    setPersistenceError(null);
    const formData = proposalDraftFormData(data.draft_id, workspaceSlug, projectId);
    startSaving(async () => {
      try {
        const savedVersion = await savePromptProposalAsVersion(formData);
        onProposalSaved(savedVersion);
        router.refresh();
      } catch {
        setPersistenceError("The Prompt Version could not be saved. Check that all configured placeholders are still present, then try again.");
      } finally {
        saveInFlight.current = false;
        onSavingChange(false);
      }
    });
  }

  return (
    <section aria-labelledby="prompt-proposal-heading" className="space-y-3 pb-4">
      <div className="rounded-xl border border-guard-line bg-white p-4 shadow-card sm:p-5">
        <h2 id="prompt-proposal-heading" className="text-base font-semibold text-guard-ink">Prompt Proposal</h2>
        {data.is_stale ? (
          <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-guard-amberSoft p-3 text-sm leading-6 text-guard-amber">
            This proposal is stale because evaluation evidence changed. It remains available for reference, but it cannot be edited or saved. Run Error Analysis and create a fresh proposal.
          </p>
        ) : null}
        <div className="mt-3 grid overflow-hidden rounded-lg border border-guard-line sm:grid-cols-2 xl:grid-cols-[0.72fr_0.72fr_0.82fr_1.1fr_2.1fr]">
          <div className="relative border-b border-guard-line bg-white px-4 py-3 sm:border-r xl:border-b-0">
            <p className="text-xs font-medium text-guard-muted">Version proposal</p>
            <p className="mt-1 text-lg font-semibold text-guard-ink">
              v{data.source_prompt.version_number} <span aria-hidden="true" className="text-guard-muted">→</span>{" "}
              v{data.proposed_version_number}
            </p>
            <FileText aria-hidden="true" className="absolute bottom-3 right-3 h-5 w-5 text-guard-primary/80" />
          </div>
          <SummaryItem label="Meaningful changes" value={data.proposal.change_annotations.length} />
          <SummaryItem label="Failed cases considered" value={data.failed_test_case_count} />
          <SummaryItem label="Highest-priority pattern" value={highestPriorityPattern ?? "Not available"} compact />
          <div className="border-t border-guard-line bg-white px-4 py-3 sm:col-span-2 xl:col-span-1 xl:border-l xl:border-t-0 xl:px-5">
            <p className="text-xs font-semibold text-guard-ink">Why this proposal?</p>
            <p className="mt-1 text-xs leading-5 text-guard-text sm:text-sm">{data.proposal.change_summary || "No summary was provided."}</p>
          </div>
        </div>
      </div>

      <section ref={comparisonRef} aria-label="Prompt comparison" className="min-w-0 space-y-3">
        <div className="sm:hidden">
          <div className="grid grid-cols-2 rounded-lg border border-guard-lineStrong bg-white p-1" role="tablist" aria-label="Prompt comparison panels">
            {(["before", "after"] as const).map((pane) => (
              <button
                key={pane}
                type="button"
                role="tab"
                aria-selected={mobilePane === pane}
                aria-controls={`${pane}-prompt-panel`}
                onClick={() => setMobilePane(pane)}
                className={cn(
                  "focus-ring rounded-md px-3 py-2 text-sm font-semibold",
                  mobilePane === pane ? "bg-guard-primarySoft text-guard-primaryHover" : "text-guard-muted"
                )}
              >
                {pane === "before" ? "Before" : "After"}
              </button>
            ))}
          </div>
        </div>

        <div className="relative grid min-w-0 gap-2 md:grid-cols-2">
          <div className={cn("min-w-0", mobilePane !== "before" && "hidden sm:block")}>
            <DiffPane
              id="before-prompt-panel"
              title="Before — Current System Prompt"
              badge={`v${data.source_prompt.version_number} current`}
              side="before"
              rows={diff}
              selectedChangeId={selectedChangeId}
              scrollRef={beforeScrollRef}
              rowRefs={beforeRowRefs}
              onScroll={(event) => synchronizeScroll("before", event)}
              onSelectChange={(changeId) => selectChange(changeId)}
            />
          </div>
          <div className={cn("min-w-0", mobilePane !== "after" && "hidden sm:block")}>
            {isEditing ? (
              <div id="after-prompt-panel" className="overflow-hidden rounded-lg border border-guard-primaryLine bg-white shadow-card">
                <EditorHeader
                  title="After — Proposed System Prompt"
                  badge={`v${data.proposed_version_number} editing`}
                  status={editingText !== proposedText ? "Unsaved changes" : undefined}
                />
                <label className="sr-only" htmlFor="proposed-prompt-editor">Edit proposed system prompt</label>
                <textarea
                  id="proposed-prompt-editor"
                  value={editingText}
                  onChange={(event) => setEditingText(event.target.value)}
                  disabled={editingPending}
                  spellCheck={false}
                  className="focus-ring block h-[30rem] w-full resize-none overflow-auto border-0 bg-white p-4 font-mono text-[13px] leading-7 text-guard-ink disabled:cursor-wait disabled:bg-guard-surfaceMuted"
                />
              </div>
            ) : (
              <DiffPane
                id="after-prompt-panel"
                title="After — Proposed System Prompt"
                badge={`v${data.proposed_version_number} proposed`}
                side="after"
                rows={diff}
                selectedChangeId={selectedChangeId}
                scrollRef={afterScrollRef}
                rowRefs={afterRowRefs}
                onScroll={(event) => synchronizeScroll("after", event)}
                onSelectChange={(changeId) => selectChange(changeId)}
              />
            )}
          </div>
          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[4.75rem] z-10 hidden h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full bg-guard-primary text-xs font-semibold text-white shadow-md md:flex">↔</span>
        </div>
      </section>

      <section aria-labelledby="proposed-changes-heading" className="w-full rounded-xl border border-guard-line bg-white p-4 shadow-card sm:p-5">
        <h3 id="proposed-changes-heading" className="text-base font-semibold text-guard-ink">Proposed changes</h3>
        {annotationsStale ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-guard-amberSoft p-3 text-xs leading-5 text-guard-amber">
            Change explanations were generated for the original proposal and may not exactly match your edits.
          </p>
        ) : null}
        <ChangeOverview
          annotations={data.proposal.change_annotations}
          selectedChangeId={selectedChangeId}
          onSelect={(changeId) => selectChange(changeId, true)}
        />
        {selectedAnnotation ? (
          <SelectedChange
            annotation={selectedAnnotation}
            patternTitles={patternTitles}
            hasMatch={selectedHasMatch}
            onBack={() => setSelectedChangeId(null)}
          />
        ) : null}
      </section>

      <div className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto w-full max-w-4xl rounded-xl border border-guard-line bg-white/95 p-3 shadow-floating backdrop-blur-sm sm:px-4">
        {persistenceError ? <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-guard-redSoft p-3 text-sm text-guard-red">{persistenceError}</p> : null}
        {editingPending || discardPending || saving ? (
          <p aria-live="polite" className="mb-3 text-sm font-medium text-guard-muted">
            {editingPending ? "Saving changes…" : discardPending ? "Discarding…" : "Saving prompt version…"}
          </p>
        ) : null}
        <div className="grid gap-2 sm:flex sm:items-center sm:justify-center" role="group" aria-label="Prompt proposal actions">
          <button type="button" onClick={discard} disabled={saving || editingPending || discardPending} className="focus-ring inline-flex items-center justify-center gap-2 rounded-lg border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-red hover:bg-guard-redSoft disabled:opacity-50">
            <Trash2 aria-hidden="true" className="h-4 w-4" />
            {discardPending ? "Discarding…" : "Discard proposal"}
          </button>
          {isEditing ? (
            <>
              <button type="button" onClick={cancelEditing} disabled={editingPending || discardPending} className="focus-ring inline-flex items-center justify-center gap-2 rounded-lg border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-text hover:bg-guard-surfaceMuted disabled:opacity-50">
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                Cancel editing
              </button>
              <button type="button" onClick={finishEditing} disabled={editingPending || discardPending} className="focus-ring inline-flex items-center justify-center gap-2 rounded-lg border border-guard-primaryLine bg-guard-primarySoft px-4 py-2 text-sm font-semibold text-guard-primaryHover hover:bg-guard-surfaceStrong disabled:opacity-50">
                <Check aria-hidden="true" className="h-4 w-4" />
                {editingPending ? "Saving changes…" : "Done editing"}
              </button>
            </>
          ) : (
            <button type="button" onClick={beginEditing} disabled={data.is_stale || saving || discardPending} className="focus-ring inline-flex items-center justify-center gap-2 rounded-lg border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-text hover:bg-guard-surfaceMuted disabled:opacity-50">
              <Pencil aria-hidden="true" className="h-4 w-4" />
              Edit proposal
            </button>
          )}
          <button type="button" onClick={save} disabled={data.is_stale || saving || isEditing || discardPending || editingPending} className="focus-ring inline-flex items-center justify-center gap-2 rounded-lg bg-guard-primary px-5 py-2 text-sm font-semibold text-white hover:bg-guard-primaryHover disabled:cursor-not-allowed disabled:bg-slate-300">
            <Save aria-hidden="true" className="h-4 w-4" />
            {saving ? "Saving prompt version…" : `Save as Prompt v${data.proposed_version_number}`}
          </button>
        </div>
      </div>
    </section>
  );
}

function proposalDraftFormData(draftId: string, workspaceSlug: string, projectId: string) {
  const formData = new FormData();
  formData.set("draft_id", draftId);
  formData.set("workspace_slug", workspaceSlug);
  formData.set("project_id", projectId);
  return formData;
}

function SummaryItem({ label, value, compact = false }: { label: string; value: string | number; compact?: boolean }) {
  const Icon = label === "Meaningful changes" ? Pencil : label === "Failed cases considered" ? Users : Target;
  return (
    <div className={cn(
      "relative min-h-[5rem] border-b border-guard-line bg-white px-4 py-3 sm:border-r xl:border-b-0",
      compact && "bg-guard-primarySoft/70"
    )}>
      <p className="text-xs font-medium text-guard-muted">{label}</p>
      <p className={cn("mt-1 pr-8 font-semibold text-guard-ink", compact ? "text-sm leading-5" : "text-lg")}>{value}</p>
      <Icon aria-hidden="true" className="absolute bottom-3 right-3 h-5 w-5 text-guard-primary/80" />
    </div>
  );
}

function EditorHeader({ title, badge, status }: { title: string; badge: string; status?: string }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-guard-line bg-guard-surfaceMuted px-4 py-2.5">
      <h3 className="text-sm font-semibold text-guard-ink">{title}</h3>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {status ? <span className="text-xs font-medium text-guard-amber">{status}</span> : null}
        <Badge tone="primary">{badge}</Badge>
      </div>
    </div>
  );
}

function DiffPane({
  id,
  title,
  badge,
  side,
  rows,
  selectedChangeId,
  scrollRef,
  rowRefs,
  onScroll,
  onSelectChange
}: {
  id: string;
  title: string;
  badge: string;
  side: "before" | "after";
  rows: PromptDiffLine[];
  selectedChangeId: string | null;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  rowRefs: React.MutableRefObject<Array<HTMLDivElement | HTMLButtonElement | null>>;
  onScroll: (event: UIEvent<HTMLDivElement>) => void;
  onSelectChange: (changeId: string) => void;
}) {
  return (
    <section id={id} aria-label={title} className="overflow-hidden rounded-lg border border-guard-line bg-white shadow-card">
      <EditorHeader title={title} badge={badge} />
      <div ref={scrollRef} onScroll={onScroll} tabIndex={0} className="focus-ring h-[30rem] overflow-auto bg-white" aria-label={`${title} read-only prompt`}>
        <div className="min-w-max py-2 font-mono text-[13px] leading-7">
          {rows.map((row, index) => (
            <DiffRow
              key={row.key}
              ref={(node) => {
                rowRefs.current[index] = node;
              }}
              row={row}
              side={side}
              selected={Boolean(selectedChangeId && row.annotationIds.includes(selectedChangeId))}
              onSelect={row.annotationIds[0] ? () => onSelectChange(row.annotationIds[0]) : undefined}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

const DiffRow = forwardRef<HTMLDivElement | HTMLButtonElement, {
  row: PromptDiffLine;
  side: "before" | "after";
  selected: boolean;
  onSelect?: () => void;
}>(function DiffRow({ row, side, selected, onSelect }, ref) {
  const kind = side === "before" ? row.beforeKind : row.afterKind;
  const text = side === "before" ? row.beforeText : row.afterText;
  const lineNumber = side === "before" ? row.beforeLineNumber : row.afterLineNumber;
  const marker = kind === "removed" ? "−" : kind === "added" ? "+" : "";
  const className = cn(
    "grid h-7 min-w-full grid-cols-[2rem_3rem_minmax(max-content,1fr)] text-left",
    kind === "removed" && "bg-guard-redSoft text-red-900",
    kind === "added" && "bg-guard-greenSoft text-green-900",
    kind === "placeholder" && "bg-slate-50 text-slate-400",
    kind === "unchanged" && "text-guard-text",
    selected && "relative z-[1] outline outline-2 -outline-offset-2 outline-guard-primary"
  );
  const content = (
    <>
      <span aria-hidden="true" className={cn("border-r border-guard-line px-2 text-center font-semibold", kind === "removed" && "text-guard-red", kind === "added" && "text-guard-green")}>{marker}</span>
      <span aria-hidden="true" className="border-r border-guard-line bg-black/[0.02] px-2 text-right text-slate-500">{lineNumber ?? ""}</span>
      <span className="whitespace-pre px-3">{text ?? " "}</span>
      {marker ? <span className="sr-only">{kind === "removed" ? "Removed line" : "Added line"}</span> : null}
    </>
  );
  if (onSelect) {
    return <button ref={ref as React.Ref<HTMLButtonElement>} type="button" onClick={onSelect} aria-pressed={selected} className={cn("focus-ring", className)}>{content}</button>;
  }
  return <div ref={ref as React.Ref<HTMLDivElement>} className={className}>{content}</div>;
});

function ChangeOverview({
  annotations,
  selectedChangeId,
  onSelect
}: {
  annotations: PromptVNextResponse["change_annotations"];
  selectedChangeId: string | null;
  onSelect: (changeId: string) => void;
}) {
  return (
    <div className="mt-4">
      {annotations.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {annotations.map((annotation) => (
            <button
              key={annotation.change_id}
              type="button"
              onClick={() => onSelect(annotation.change_id)}
              aria-pressed={selectedChangeId === annotation.change_id}
              className={cn(
                "focus-ring group flex h-full min-h-32 w-full flex-col rounded-lg border border-l-2 bg-white p-4 text-left transition-colors",
                annotation.change_type === "change" && "border-l-amber-300",
                annotation.change_type === "add" && "border-l-green-300",
                annotation.change_type === "remove" && "border-l-red-300",
                selectedChangeId === annotation.change_id
                  ? "border-guard-primaryLine ring-2 ring-guard-primary/20"
                  : "border-y-guard-line border-r-guard-line hover:border-y-guard-primaryLine hover:border-r-guard-primaryLine"
              )}
            >
              <span className="flex w-full items-start gap-3">
                <span className={cn(
                  "mt-0.5 rounded-lg p-2",
                  annotation.change_type === "change" && "bg-guard-amberSoft text-guard-amber",
                  annotation.change_type === "add" && "bg-guard-greenSoft text-guard-green",
                  annotation.change_type === "remove" && "bg-guard-redSoft text-guard-red"
                )}>
                  {annotation.change_type === "add"
                    ? <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                    : <ListChecks aria-hidden="true" className="h-4 w-4" />}
                </span>
                <span className="min-w-0 flex-1 text-sm font-semibold leading-5 text-guard-ink">{annotation.title}</span>
                <ChangeTypeBadge type={annotation.change_type} />
              </span>
              <span className="mt-3 line-clamp-2 text-xs leading-5 text-guard-text">{annotation.rationale}</span>
              <span className="mt-auto flex flex-wrap gap-2 pt-3">
                <CountChip count={annotation.related_pattern_ids.length} singular="related pattern" plural="related patterns" />
                <CountChip count={annotation.related_test_case_ids.length} singular="related case" plural="related cases" />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-2 rounded-lg border border-dashed border-guard-lineStrong p-4 text-sm text-guard-muted">No meaningful changes were annotated. You can still review, edit, discard, or save the proposed prompt.</p>
      )}
    </div>
  );
}

function SelectedChange({
  annotation,
  patternTitles,
  hasMatch,
  onBack
}: {
  annotation: PromptVNextResponse["change_annotations"][number];
  patternTitles: Map<string, string>;
  hasMatch: boolean;
  onBack: () => void;
}) {
  return (
    <div className="mt-4 rounded-lg border border-guard-primaryLine bg-guard-primarySoft/25 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-guard-primaryLine/70 pb-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="rounded-lg bg-white p-2 text-guard-primary shadow-sm">
            <Target aria-hidden="true" className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-guard-primary">Selected change</p>
            <h4 className="mt-1 text-base font-semibold leading-6 text-guard-ink">{annotation.title}</h4>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <ChangeTypeBadge type={annotation.change_type} />
          <button type="button" onClick={onBack} className="focus-ring inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-guard-primary hover:bg-white hover:text-guard-primaryHover">
            <X aria-hidden="true" className="h-4 w-4" />
            Close details
          </button>
        </div>
      </div>
      {!hasMatch ? (
        <p className="mt-3 rounded-lg border border-guard-line bg-guard-surfaceMuted p-3 text-xs leading-5 text-guard-muted">
          This explanation remains available, but its exact location is not highlighted in the current comparison.
        </p>
      ) : null}
      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)]">
        <div>
          <Detail label="Rationale">{annotation.rationale}</Detail>
          <Detail label="Expected impact">{annotation.expected_impact}</Detail>
        </div>
        <div>
          <ChipGroup label="Related failure patterns">
            {annotation.related_pattern_ids.length
              ? annotation.related_pattern_ids.map((id) => <Badge key={id} tone="average">{patternTitles.get(id) || formatIdentifier(id)}</Badge>)
              : <span className="text-xs text-guard-muted">None linked</span>}
          </ChipGroup>
          <ChipGroup label="Related test cases">
            {annotation.related_test_case_ids.length
              ? annotation.related_test_case_ids.map((id) => <span key={id} className="inline-flex rounded-full border border-guard-primaryLine bg-guard-primarySoft px-2.5 py-1 text-xs font-medium text-guard-primaryHover">{compactId(id)}</span>)
              : <span className="text-xs text-guard-muted">None linked</span>}
          </ChipGroup>
          <ChipGroup label="Affected evaluation criteria">
            {annotation.affected_criteria.length
              ? annotation.affected_criteria.map((criterion) => <Badge key={criterion} tone="primary">{criterion}</Badge>)
              : <span className="text-xs text-guard-muted">None linked</span>}
          </ChipGroup>
        </div>
      </div>
    </div>
  );
}

function CountChip({ count, singular, plural }: { count: number; singular: string; plural: string }) {
  return (
    <span className="inline-flex rounded-md border border-guard-line bg-guard-surfaceMuted px-2 py-1 text-[11px] font-medium text-guard-muted">
      {count} {count === 1 ? singular : plural}
    </span>
  );
}

function Detail({ label, children }: { label: string; children: string }) {
  return (
    <div className="mt-5 border-t border-guard-line pt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-guard-muted">{label}</p>
      <p className="mt-2 text-sm leading-6 text-guard-text">{children}</p>
    </div>
  );
}

function ChipGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-guard-muted">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function ChangeTypeBadge({ type }: { type: "add" | "change" | "remove" }) {
  return <Badge tone={type === "add" ? "good" : type === "remove" ? "bad" : "average"}>{type === "add" ? "Added" : type === "remove" ? "Removed" : "Changed"}</Badge>;
}

function scrollRowIntoPane(
  pane: HTMLDivElement | null,
  row: HTMLDivElement | HTMLButtonElement | null,
  behavior: ScrollBehavior
) {
  if (!pane || !row) return;
  pane.scrollTo({ top: Math.max(0, row.offsetTop - pane.clientHeight / 2), behavior });
}

function compactId(value: string) {
  return value.length > 12 ? value.slice(0, 8) : value;
}

function formatIdentifier(value: string) {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
