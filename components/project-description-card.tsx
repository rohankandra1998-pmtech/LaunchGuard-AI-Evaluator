"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Braces, Crosshair, Loader2, Pencil, UserRound, X } from "lucide-react";
import { updateProjectDetails } from "@/app/actions";
import { TextArea, TextInput } from "@/components/ui";
import { formatRuntimeVariable } from "@/lib/project-overview";
import type { Project } from "@/lib/types";

export function ProjectDescriptionCard({
  project,
  workspaceSlug
}: {
  project: Project;
  workspaceSlug: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const variables = (project.variables || []).map((variable) => variable.trim()).filter(Boolean);

  function openDialog() {
    setError("");
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    if (pending) return;
    dialogRef.current?.close();
  }

  function saveProject(formData: FormData) {
    setError("");
    startTransition(async () => {
      try {
        await updateProjectDetails(formData);
        dialogRef.current?.close();
        router.refresh();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Could not update the project.");
      }
    });
  }

  return (
    <>
      <section
        aria-labelledby="project-description-title"
        className="h-full overflow-hidden rounded-xl border border-guard-line bg-guard-surface shadow-card"
      >
        <div className="flex items-center justify-between gap-4 border-b border-guard-line px-5 py-4 sm:px-6">
          <h2 id="project-description-title" className="text-lg font-semibold text-guard-ink">
            Project description
          </h2>
          <button
            type="button"
            onClick={openDialog}
            className="focus-ring inline-flex min-h-9 items-center gap-2 rounded-lg border border-guard-line bg-white px-3 py-1.5 text-sm font-semibold text-guard-primary transition hover:border-guard-primaryLine hover:bg-guard-primarySoft"
          >
            <Pencil aria-hidden="true" className="h-4 w-4" />
            Edit
          </button>
        </div>

        <dl>
          <div className="grid gap-3 border-b border-guard-line px-5 py-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:px-6">
            <dt className="flex items-center gap-3 text-sm font-medium text-guard-text">
              <UserRound aria-hidden="true" className="h-5 w-5 shrink-0 text-guard-muted" />
              Target user
            </dt>
            <dd className="min-w-0 whitespace-pre-line break-words text-sm leading-6 text-guard-text">
              {project.target_user || "No target user defined"}
            </dd>
          </div>

          <div className="grid gap-3 border-b border-guard-line px-5 py-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:px-6">
            <dt className="flex items-center gap-3 text-sm font-medium text-guard-text">
              <Crosshair aria-hidden="true" className="h-5 w-5 shrink-0 text-guard-muted" />
              Primary objective
            </dt>
            <dd className="min-w-0 whitespace-pre-line break-words text-sm leading-6 text-guard-text">
              {project.description || project.goal || "No project description yet."}
            </dd>
          </div>

          <div className="grid gap-3 px-5 py-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:px-6">
            <dt className="flex items-center gap-3 text-sm font-medium text-guard-text">
              <Braces aria-hidden="true" className="h-5 w-5 shrink-0 text-guard-muted" />
              Runtime variables
            </dt>
            <dd className="flex min-w-0 flex-wrap gap-2">
              {variables.length ? variables.map((variable) => (
                <span
                  key={variable}
                  className="max-w-full break-all rounded-lg border border-guard-primaryLine bg-guard-primarySoft px-3 py-1.5 font-mono text-xs font-semibold text-guard-primaryHover"
                >
                  {formatRuntimeVariable(variable)}
                </span>
              )) : <span className="text-sm text-guard-muted">No runtime variables</span>}
            </dd>
          </div>
        </dl>
      </section>

      <dialog
        ref={dialogRef}
        aria-labelledby="edit-project-title"
        className="m-auto w-[min(42rem,calc(100%-2rem))] rounded-2xl border border-guard-line bg-white p-0 text-guard-text shadow-floating backdrop:bg-guard-ink/35"
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <form action={saveProject}>
          <input type="hidden" name="workspace_slug" value={workspaceSlug} />
          <input type="hidden" name="project_id" value={project.id} />
          <div className="flex items-start justify-between gap-4 border-b border-guard-line px-5 py-4 sm:px-6">
            <div>
              <h2 id="edit-project-title" className="text-lg font-semibold text-guard-ink">Edit project</h2>
              <p className="mt-1 text-sm text-guard-muted">Update the overview details shown to collaborators.</p>
            </div>
            <button
              type="button"
              onClick={closeDialog}
              disabled={pending}
              aria-label="Close edit project dialog"
              className="focus-ring rounded-lg p-2 text-guard-muted transition hover:bg-guard-primarySoft hover:text-guard-primary disabled:opacity-50"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>

          <div className="grid max-h-[65vh] gap-4 overflow-y-auto px-5 py-5 sm:grid-cols-2 sm:px-6">
            <label className="text-sm font-medium text-guard-text">
              Project name
              <TextInput
                required
                name="name"
                maxLength={120}
                defaultValue={project.name}
                className="mt-2"
              />
            </label>
            <label className="text-sm font-medium text-guard-text">
              AI product type
              <TextInput
                name="product_type"
                maxLength={120}
                defaultValue={project.product_type}
                className="mt-2"
              />
            </label>
            <label className="text-sm font-medium text-guard-text">
              Project goal
              <TextInput
                name="goal"
                maxLength={250}
                defaultValue={project.goal}
                className="mt-2"
              />
            </label>
            <label className="text-sm font-medium text-guard-text">
              Target user
              <TextInput
                name="target_user"
                maxLength={250}
                defaultValue={project.target_user}
                className="mt-2"
              />
            </label>
            <label className="text-sm font-medium text-guard-text sm:col-span-2">
              Description
              <TextArea
                name="description"
                maxLength={1000}
                defaultValue={project.description || ""}
                className="mt-2 min-h-32"
              />
            </label>
            {error ? (
              <p role="alert" className="rounded-lg border border-red-200 bg-guard-redSoft px-3 py-2 text-sm text-guard-red sm:col-span-2">
                {error}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-guard-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={closeDialog}
              disabled={pending}
              className="focus-ring min-h-10 rounded-lg border border-guard-lineStrong bg-white px-4 py-2 text-sm font-semibold text-guard-text transition hover:bg-guard-surfaceMuted disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-guard-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-guard-primaryHover disabled:opacity-60"
            >
              {pending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
              {pending ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
