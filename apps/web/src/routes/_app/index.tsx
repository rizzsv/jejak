import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { projectSortSchema, projectStatusSchema } from "@vaaleant/shared";
import type { Project, ProjectSort, ProjectStatus } from "@vaaleant/shared";
import { Archive, ArchiveRestore, FolderOpen, Plus } from "lucide-react";
import { useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { z } from "zod";
import { EmptyState } from "@/components/empty-state";
import { ErrorState, errorMessage } from "@/components/error-state";
import { ProjectActions } from "@/components/project-actions";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ColorDot, Skeleton } from "@/components/ui/misc";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppActions } from "@/lib/app-actions";
import { cn } from "@/lib/cn";
import { formatFullDate, formatRelativeDate, isStale } from "@/lib/format-date";
import { useSetProjectStatus } from "@/lib/project-actions";
import { projectPagesQuery } from "@/lib/queries";
import { strings } from "@/strings";

/*
 * Dashboard (RIZ-95, RIZ-94): every project in one dense list. Active projects come newest
 * progress commit first by default (or by name, or last change), with the next step of their last
 * commit and the number of cards in progress, so a project left alone is easy to spot. The
 * "Diarsipkan" view lists archived projects with restore and permanent delete.
 */
const dashboardSearchSchema = z.object({
  view: projectStatusSchema.optional().catch(undefined),
  sort: projectSortSchema.optional().catch(undefined),
});

export const Route = createFileRoute("/_app/")({
  validateSearch: dashboardSearchSchema,
  loaderDeps: ({ search }) => ({ view: search.view ?? "active", sort: search.sort ?? "recent" }),
  loader: ({ context, deps }) =>
    context.queryClient.infiniteQuery({
      ...projectPagesQuery(deps.view, deps.sort),
      staleTime: "static",
    }),
  pendingComponent: DashboardSkeleton,
  errorComponent: DashboardError,
  component: Dashboard,
});

function Dashboard() {
  const search = Route.useSearch();
  const view: ProjectStatus = search.view ?? "active";
  const sort: ProjectSort = search.sort ?? "recent";
  const navigate = Route.useNavigate();
  const { openCreateProject } = useAppActions();
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } =
    useSuspenseInfiniteQuery(projectPagesQuery(view, sort));
  const projects = data.pages.flatMap((page) => page.items);
  const archived = view === "archived";

  const count = archived
    ? strings.dashboard.archivedCount(projects.length, hasNextPage)
    : strings.dashboard.count(projects.length, hasNextPage);

  return (
    <DashboardFrame
      count={projects.length > 0 ? count : undefined}
      action={
        // An empty list offers "Buat project pertama" in its empty state instead.
        archived || projects.length === 0 ? null : (
          <Button size="sm" className="ml-auto" onClick={openCreateProject}>
            <Icon icon={Plus} />
            {strings.dashboard.create}
          </Button>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label={strings.dashboard.views} className="flex gap-4 border-b border-border">
          {(["active", "archived"] as const).map((option) => (
            <Link
              key={option}
              to="/"
              search={(previous) => ({
                ...previous,
                view: option === "active" ? undefined : option,
              })}
              aria-current={view === option ? "page" : undefined}
              className={cn(
                "-mb-px flex h-control tap-target items-center border-b-2 text-base transition-fast",
                view === option
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {option === "active" ? strings.dashboard.active : strings.dashboard.archived}
            </Link>
          ))}
        </nav>
        {projects.length > 1 || sort !== "recent" ? (
          <div className="ml-auto flex items-center gap-2">
            <span id="dashboard-sort" className="text-sm text-muted-foreground max-sm:sr-only">
              {strings.dashboard.sort}
            </span>
            <Select
              value={sort}
              onValueChange={(value) => {
                const parsed = projectSortSchema.safeParse(value);
                if (!parsed.success) return;
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    sort: parsed.data === "recent" ? undefined : parsed.data,
                  }),
                  replace: true,
                });
              }}
            >
              <SelectTrigger className="w-auto" aria-labelledby="dashboard-sort">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {projectSortSchema.options.map((option) => (
                  <SelectItem key={option} value={option}>
                    {strings.dashboard.sortOptions[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>

      {projects.length === 0 ? (
        archived ? (
          <EmptyState
            icon={Archive}
            title={strings.dashboard.noArchivedTitle}
            body={strings.dashboard.noArchivedBody}
          />
        ) : (
          <EmptyState
            icon={FolderOpen}
            title={strings.empty.noProjectsTitle}
            body={strings.empty.noProjectsBody}
            action={<Button onClick={openCreateProject}>{strings.dashboard.createFirst}</Button>}
          />
        )
      ) : (
        <ProjectRows
          projects={projects}
          label={
            archived ? strings.dashboard.archivedListLabel : strings.dashboard.listLabelBy[sort]
          }
        />
      )}
      {isFetchNextPageError ? (
        <p role="alert" className="text-sm text-destructive">
          {strings.dashboard.loadMoreError}
        </p>
      ) : null}
      {hasNextPage ? (
        <Button
          variant="secondary"
          className="self-start"
          loading={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {strings.dashboard.loadMore}
        </Button>
      ) : null}
    </DashboardFrame>
  );
}

function DashboardFrame({
  count,
  action,
  children,
}: {
  count?: string | undefined;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-4 px-4 py-6 md:px-6">
      <header className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">{strings.dashboard.title}</h1>
        {count ? <span className="text-sm text-muted-foreground">{count}</span> : null}
        {action}
      </header>
      {children}
    </div>
  );
}

const MOVE_KEYS = ["ArrowDown", "ArrowUp", "Home", "End"];

/**
 * One row per project. Arrow keys, Home and End move between rows and Enter opens one (RIZ-95).
 * Only the current row's link and its buttons are in the tab order (roving tabindex), so Tab
 * leaves the list quickly.
 */
function ProjectRows({ projects, label }: { projects: Project[]; label: string }) {
  const [active, setActive] = useState(0);
  const current = Math.min(active, projects.length - 1);

  const onKeyDown = (event: KeyboardEvent<HTMLAnchorElement>) => {
    if (!MOVE_KEYS.includes(event.key)) return;
    event.preventDefault();
    const last = projects.length - 1;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? last
          : event.key === "ArrowDown"
            ? Math.min(current + 1, last)
            : Math.max(current - 1, 0);
    const rows = event.currentTarget
      .closest("ul")
      ?.querySelectorAll<HTMLAnchorElement>("a[data-project-row]");
    rows?.[next]?.focus();
  };

  return (
    <ul
      aria-label={label}
      className="flex flex-col divide-y divide-border rounded-md border border-border"
    >
      {projects.map((project, index) => (
        <li
          key={project.id}
          className="flex items-center gap-1 pr-2 transition-fast hover:bg-muted"
        >
          <ProjectRow
            project={project}
            tabIndex={index === current ? 0 : -1}
            onKeyDown={onKeyDown}
            onFocus={() => {
              setActive(index);
            }}
          />
          {project.status === "archived" ? (
            <RestoreButton project={project} tabIndex={index === current ? 0 : -1} />
          ) : null}
          <ProjectActions
            project={project}
            className="size-control-sm shrink-0"
            tabIndex={index === current ? 0 : -1}
          />
        </li>
      ))}
    </ul>
  );
}

function RestoreButton({ project, tabIndex }: { project: Project; tabIndex: number }) {
  const setStatus = useSetProjectStatus();
  return (
    <Button
      variant="secondary"
      size="sm"
      className="shrink-0"
      tabIndex={tabIndex}
      onClick={() => {
        setStatus.mutate({ project, status: "active" });
      }}
    >
      <Icon icon={ArchiveRestore} />
      <span className="max-sm:sr-only">{strings.projectActions.restore}</span>
    </Button>
  );
}

function ProjectRow({
  project,
  tabIndex,
  onKeyDown,
  onFocus,
}: {
  project: Project;
  tabIndex: number;
  onKeyDown: (event: KeyboardEvent<HTMLAnchorElement>) => void;
  onFocus: () => void;
}) {
  const archived = project.status === "archived";
  // A project with no commit yet is measured from its creation date.
  const stale = !archived && isStale(project.lastCommitAt ?? project.createdAt);

  return (
    <Link
      to="/p/$projectKey/board"
      params={{ projectKey: project.key }}
      tabIndex={tabIndex}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      data-project-row=""
      className="flex tap-target min-h-control min-w-0 flex-1 items-center gap-3 py-2 pl-3"
    >
      <ColorDot color={project.color} />
      <span className="flex min-w-0 flex-1 flex-col gap-x-3 lg:flex-row lg:items-baseline">
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-base font-medium">{project.name}</span>
            <span className="font-mono text-xs text-muted-foreground">{project.key}</span>
          </span>
          {!archived && project.lastNextStep ? (
            <span className="truncate text-sm text-muted-foreground">
              {strings.dashboard.nextStep(project.lastNextStep)}
            </span>
          ) : null}
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground lg:ml-auto lg:shrink-0">
          {archived ? (
            <time dateTime={project.updatedAt} title={formatFullDate(project.updatedAt)}>
              {strings.dashboard.archivedOn(formatRelativeDate(project.updatedAt))}
            </time>
          ) : (
            <>
              {project.inProgressCount > 0 ? (
                <>
                  <span>{strings.dashboard.inProgress(project.inProgressCount)}</span>
                  <span aria-hidden="true">·</span>
                </>
              ) : null}
              {stale ? (
                <>
                  <span>{strings.dashboard.stale}</span>
                  <span aria-hidden="true">·</span>
                </>
              ) : null}
              {project.lastCommitAt ? (
                <time dateTime={project.lastCommitAt} title={formatFullDate(project.lastCommitAt)}>
                  {strings.dashboard.lastCommit(formatRelativeDate(project.lastCommitAt))}
                </time>
              ) : (
                <span>{strings.dashboard.noCommit}</span>
              )}
            </>
          )}
        </span>
      </span>
    </Link>
  );
}

function DashboardSkeleton() {
  return (
    <DashboardFrame>
      <div
        className="flex flex-col divide-y divide-border rounded-md border border-border"
        aria-busy="true"
      >
        <span className="sr-only">{strings.common.loading}</span>
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex h-control items-center gap-3 px-3">
            <Skeleton className="size-2 rounded-full" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="ml-auto h-4 w-1/4" />
          </div>
        ))}
      </div>
    </DashboardFrame>
  );
}

function DashboardError({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <ErrorState
      message={errorMessage(error, strings.dashboard.loadError)}
      onRetry={() => void router.invalidate()}
    />
  );
}
