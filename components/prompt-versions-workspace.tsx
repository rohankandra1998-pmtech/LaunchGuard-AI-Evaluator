"use client";

import { useMemo, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { PromptVersionCard, type PromptVersionSummary } from "@/components/prompt-version-card";

type StatusFilter = "all" | "active" | "draft" | "evaluated";
type SortOption = "latest" | "oldest" | "version-desc" | "version-asc";

export function PromptVersionsWorkspace({
  projectId,
  versions,
  workspaceSlug
}: {
  projectId: string;
  versions: PromptVersionSummary[];
  workspaceSlug: string;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortOption>("latest");

  const visibleVersions = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const filtered = versions.filter((version) => {
      const matchesStatus =
        status === "all" ||
        (status === "active" && version.is_active) ||
        (status === "draft" && !version.is_active && !version.history.hasHistory) ||
        (status === "evaluated" && !version.is_active && version.history.hasHistory);
      if (!matchesStatus) return false;
      if (!normalizedQuery) return true;

      return [
        `v${version.version_number}`,
        String(version.version_number),
        version.notes ?? "",
        version.model_used
      ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
    });

    return [...filtered].sort((a, b) => {
      if (sort === "latest") {
        if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sort === "oldest") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sort === "version-desc") return b.version_number - a.version_number;
      return a.version_number - b.version_number;
    });
  }, [query, sort, status, versions]);

  const resetFilters = () => {
    setQuery("");
    setStatus("all");
    setSort("latest");
  };

  if (versions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-guard-primaryLine bg-guard-surfaceMuted p-8 text-center">
        <h2 className="text-base font-semibold text-guard-ink">No prompt versions</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-guard-muted">
          Create a project to generate Prompt Version 1 automatically.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="relative min-w-0 flex-1 lg:max-w-sm">
          <label htmlFor="prompt-version-search" className="sr-only">
            Search prompt versions
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-guard-muted"
          />
          <input
            id="prompt-version-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search versions..."
            className="focus-ring h-10 w-full rounded-lg border border-guard-lineStrong bg-white py-2 pl-10 pr-3 text-sm text-guard-ink placeholder:text-guard-muted hover:border-guard-primaryLine"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:flex">
          <div>
            <label htmlFor="prompt-version-status" className="sr-only">
              Filter prompt versions by status
            </label>
            <select
              id="prompt-version-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as StatusFilter)}
              className="focus-ring h-10 w-full rounded-lg border border-guard-lineStrong bg-white px-3 text-sm text-guard-ink hover:border-guard-primaryLine lg:w-36"
            >
              <option value="all">Status: All</option>
              <option value="active">Status: Active</option>
              <option value="draft">Status: Draft</option>
              <option value="evaluated">Status: Evaluated</option>
            </select>
          </div>

          <div>
            <label htmlFor="prompt-version-sort" className="sr-only">
              Sort prompt versions
            </label>
            <select
              id="prompt-version-sort"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortOption)}
              className="focus-ring h-10 w-full rounded-lg border border-guard-lineStrong bg-white px-3 text-sm text-guard-ink hover:border-guard-primaryLine lg:w-48"
            >
              <option value="latest">Sort: Latest first</option>
              <option value="oldest">Sort: Oldest first</option>
              <option value="version-desc">Version: highest first</option>
              <option value="version-asc">Version: lowest first</option>
            </select>
          </div>
        </div>

        <p
          aria-live="polite"
          aria-atomic="true"
          className="text-sm font-semibold text-guard-text lg:ml-auto lg:pb-2"
        >
          {visibleVersions.length} version{visibleVersions.length === 1 ? "" : "s"}
        </p>
      </div>

      {visibleVersions.length ? (
        <div className="space-y-3">
          {visibleVersions.map((version) => (
            <PromptVersionCard
              key={version.id}
              projectId={projectId}
              version={version}
              workspaceSlug={workspaceSlug}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-guard-primaryLine bg-guard-surfaceMuted p-8 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-guard-primarySoft text-guard-primary">
            <SlidersHorizontal aria-hidden="true" className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-guard-ink">No matching prompt versions</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-guard-muted">
            Try a different search term or reset the current filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="focus-ring mt-4 inline-flex items-center justify-center rounded-lg bg-guard-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-guard-primaryHover"
          >
            Reset filters
          </button>
        </div>
      )}
    </>
  );
}
