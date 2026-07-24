"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { FolderPlus, Inbox, Plus, Search, Trash2, X } from "lucide-react";
import { WorkspaceProjectCard, type WorkspaceProjectViewModel } from "@/components/workspace-project-card";

type SortOption =
  | "recent"
  | "oldest"
  | "name-asc"
  | "name-desc"
  | "prompt-versions"
  | "test-cases"
  | "reviewed";

const primaryButtonClass =
  "focus-ring inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-guard-primary px-4 text-sm font-semibold text-white transition hover:bg-guard-primaryHover";
const secondaryButtonClass =
  "focus-ring inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-guard-lineStrong bg-white px-4 text-sm font-semibold text-guard-primaryHover transition hover:border-guard-primaryLine hover:bg-guard-primarySoft";

export function WorkspaceProjectsDirectory({
  workspaceSlug,
  projects,
  trashCount
}: {
  workspaceSlug: string;
  projects: WorkspaceProjectViewModel[];
  trashCount: number;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortOption>("recent");
  const [shortcut, setShortcut] = useState("Ctrl K");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShortcut(navigator.platform.toLowerCase().includes("mac") ? "⌘ K" : "Ctrl K");
    const focusSearch = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isFormField = target?.matches("input, textarea, select, [contenteditable='true']");
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !isFormField) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleProjects = useMemo(() => {
    const filtered = projects.filter((project) =>
      `${project.name} ${project.productType} ${project.goal} ${project.description}`
        .toLocaleLowerCase()
        .includes(normalizedQuery)
    );

    return [...filtered].sort((a, b) => {
      switch (sort) {
        case "oldest":
          return Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
        case "name-asc":
          return a.name.localeCompare(b.name);
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "prompt-versions":
          return b.promptVersionCount - a.promptVersionCount;
        case "test-cases":
          return b.testCaseCount - a.testCaseCount;
        case "reviewed":
          return b.reviewedCount - a.reviewedCount;
        default:
          return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      }
    });
  }, [normalizedQuery, projects, sort]);

  const trashHref = `/workspaces/${workspaceSlug}/trash`;
  const createHref = `/workspaces/${workspaceSlug}/projects/new`;

  if (projects.length === 0) {
    return (
      <section className="rounded-xl border border-dashed border-guard-primaryLine bg-guard-surface p-8 text-center shadow-card sm:p-10">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-guard-primarySoft text-guard-primary">
          <Inbox aria-hidden="true" className="h-6 w-6" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-guard-ink">
          {trashCount > 0 ? "No active projects" : "No evaluation projects yet"}
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-guard-muted">
          {trashCount > 0
            ? "This workspace has projects in Trash. Restore one or create a new active project."
            : "Anyone can create the first AI project in this workspace and Prompt Version 1 will be added automatically."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {trashCount > 0 ? (
            <Link href={trashHref} className={secondaryButtonClass}>
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              Open Trash
            </Link>
          ) : null}
          <Link href={createHref} className={primaryButtonClass}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            Create AI Project
          </Link>
        </div>
      </section>
    );
  }

  return (
    <>
      <section aria-label="Project controls" className="rounded-xl border border-guard-line bg-guard-surface p-4 shadow-card">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <label className="relative block min-w-0 xl:max-w-md xl:flex-1">
            <span className="sr-only">Search projects by name, product type, goal, or description</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-guard-muted" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search projects by name or description..."
              className="focus-ring h-11 w-full rounded-lg border border-guard-lineStrong bg-white pl-10 pr-20 text-sm text-guard-ink placeholder:text-guard-muted hover:border-guard-primaryLine"
            />
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded bg-guard-surfaceMuted px-2 py-1 text-[11px] text-guard-muted">
              {shortcut}
            </kbd>
          </label>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap xl:ml-auto xl:flex-nowrap">
            <label className="flex h-11 min-w-0 items-center gap-2 rounded-lg border border-guard-lineStrong bg-white px-3 text-sm text-guard-muted sm:min-w-60">
              <span className="shrink-0">Sort by:</span>
              <select
                aria-label="Sort projects"
                value={sort}
                onChange={(event) => setSort(event.target.value as SortOption)}
                className="focus-ring min-w-0 flex-1 bg-transparent font-medium text-guard-text"
              >
                <option value="recent">Last activity: newest</option>
                <option value="oldest">Last activity: oldest</option>
                <option value="name-asc">Name: A–Z</option>
                <option value="name-desc">Name: Z–A</option>
                <option value="prompt-versions">Most prompt versions</option>
                <option value="test-cases">Most test cases</option>
                <option value="reviewed">Most reviewed</option>
              </select>
            </label>

            <Link href={trashHref} className={secondaryButtonClass}>
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              {trashCount > 0 ? `Trash (${trashCount})` : "Trash"}
            </Link>
            <Link href={createHref} className={primaryButtonClass}>
              <Plus aria-hidden="true" className="h-4 w-4" />
              Create AI Project
            </Link>
          </div>
        </div>
      </section>

      {visibleProjects.length > 0 ? (
        <section aria-label="AI projects" className="mt-4 grid gap-4 lg:grid-cols-2">
          {visibleProjects.map((project) => (
            <WorkspaceProjectCard key={project.id} workspaceSlug={workspaceSlug} project={project} />
          ))}
        </section>
      ) : (
        <section className="mt-4 rounded-xl border border-dashed border-guard-primaryLine bg-guard-surface p-10 text-center shadow-card">
          <FolderPlus aria-hidden="true" className="mx-auto h-7 w-7 text-guard-primary" />
          <h2 className="mt-3 text-lg font-semibold text-guard-ink">No matching projects</h2>
          <p className="mt-2 text-sm text-guard-muted">
            Try another name or description, or clear your search to see every project.
          </p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="focus-ring mt-4 inline-flex items-center gap-2 rounded-md border border-guard-primaryLine px-4 py-2 text-sm font-semibold text-guard-primary hover:bg-guard-primarySoft"
          >
            <X aria-hidden="true" className="h-4 w-4" />
            Clear search
          </button>
        </section>
      )}
    </>
  );
}
