"use client";

import { useId, useRef } from "react";
import { Maximize2, X } from "lucide-react";

export function PromptPreviewDialog({
  isActive,
  model,
  prompt,
  versionNumber
}: {
  isActive: boolean;
  model: string;
  prompt: string;
  versionNumber: number;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
        className="focus-ring inline-flex items-center gap-2 rounded-md px-2 py-1 text-xs font-semibold text-guard-primary transition hover:bg-guard-primarySoft sm:text-sm"
      >
        <Maximize2 aria-hidden="true" className="h-3.5 w-3.5" />
        Expand prompt
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
        onClose={() => triggerRef.current?.focus()}
        className="m-auto max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-5xl overflow-hidden rounded-2xl border border-guard-line bg-white p-0 text-left text-guard-text shadow-floating backdrop:bg-slate-900/35 backdrop:backdrop-blur-sm"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-guard-line bg-white px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-semibold text-guard-ink">
              Prompt Version v{versionNumber}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span
                className={
                  isActive
                    ? "rounded-full border border-green-200 bg-guard-greenSoft px-2.5 py-1 font-medium text-guard-green"
                    : "rounded-full border border-guard-lineStrong bg-slate-100 px-2.5 py-1 font-medium text-slate-700"
                }
              >
                {isActive ? "Active" : "Draft"}
              </span>
              <span className="rounded-full border border-guard-primaryLine bg-guard-primarySoft px-2.5 py-1 font-medium text-guard-primaryHover">
                {model}
              </span>
            </div>
            <p id={descriptionId} className="sr-only">
              Complete system prompt for Prompt Version v{versionNumber}.
            </p>
          </div>
          <button
            type="button"
            autoFocus
            aria-label="Close full prompt"
            onClick={() => dialogRef.current?.close()}
            className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-guard-lineStrong bg-white text-guard-muted transition hover:bg-guard-surfaceMuted hover:text-guard-ink"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[calc(100vh-10rem)] overflow-y-auto p-5 sm:p-6">
          <pre className="whitespace-pre-wrap break-words rounded-xl border border-guard-line bg-guard-surfaceMuted p-4 font-mono text-sm leading-7 text-guard-ink sm:p-6">
            {prompt}
          </pre>
        </div>
      </dialog>
    </>
  );
}
