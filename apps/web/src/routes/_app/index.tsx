import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import type { Project } from "@vaaleant/shared";
import { FolderOpen, Plus } from "lucide-react";
import { useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { CreateProjectDialog } from "@/components/create-project-dialog";
import { EmptyState } from "@/components/empty-state";
import { ErrorState, errorMessage } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { ColorDot, Skeleton } from "@/components/ui/misc";
import { formatFullDate, formatRelativeDate, isStale } from "@/lib/format-date";
import { projectPagesQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { Icon } from "@/components/ui/icon";

/*
 * Dashboard (RIZ-95): every active project in one dense list, most recent progress commit first,
 * so a project that has been left alone is easy to spot, with the next step of its last commit.
 * The In progress count, sort options and archived projects are not built (see UX_SPECIFICATION).
 */
export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.queryClient.infiniteQuery({ ...projectPagesQuery, staleTime: "static" }),
  pendingComponent: DashboardSkeleton,
  errorComponent: DashboardError,
  component: Dashboard,
});

function Dashboard() {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } =
    useSuspenseInfiniteQuery(projectPagesQuery);
  const projects = data.pages.flatMap((page) => page.items);
  const [creating, setCreating] = useState(false);
  const openCreate = () => {
    setCreating(true);
  };
  const dialog = <CreateProjectDialog open={creating} onOpenChange={setCreating} />;

  if (projects.length === 0) {
    return (
      <>
        <EmptyState
          icon={FolderOpen}
          title={strings.empty.noProjectsTitle}
          body={strings.empty.noProjectsBody}
          action={<Button onClick={openCreate}>{strings.dashboard.create}</Button>}
        />
        {dialog}
      </>
    );
  }

  return (
    <DashboardFrame
      count={strings.dashboard.count(projects.length, hasNextPage)}
      action={
        <Button size="sm" className="ml-auto" onClick={openCreate}>
          <Icon icon={Plus} />
          {strings.dashboard.create}
        </Button>
      }
    >
      <ProjectRows projects={projects} />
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
      {dialog}
    </DashboardFrame>
  );
}

function DashboardFrame({
  count,
  action,
  children,
}: {
  count?: string;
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
 * Only the current row is in the tab order (roving tabindex), so Tab leaves the list in one step.
 */
function ProjectRows({ projects }: { projects: Project[] }) {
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
    event.currentTarget.closest("ul")?.querySelectorAll<HTMLAnchorElement>("a")[next]?.focus();
  };

  return (
    <ul
      aria-label={strings.dashboard.listLabel}
      className="flex flex-col divide-y divide-border rounded-md border border-border"
    >
      {projects.map((project, index) => (
        <li key={project.id}>
          <ProjectRow
            project={project}
            tabIndex={index === current ? 0 : -1}
            onKeyDown={onKeyDown}
            onFocus={() => {
              setActive(index);
            }}
          />
        </li>
      ))}
    </ul>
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
  // A project with no commit yet is measured from its creation date.
  const stale = isStale(project.lastCommitAt ?? project.createdAt);

  return (
    <Link
      to="/p/$projectKey/board"
      params={{ projectKey: project.key }}
      tabIndex={tabIndex}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      className="flex tap-target min-h-control items-center gap-3 px-3 py-2 transition-fast hover:bg-muted"
    >
      <ColorDot color={project.color} />
      <span className="flex min-w-0 flex-1 flex-col gap-x-3 md:flex-row md:items-baseline">
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-base font-medium">{project.name}</span>
            <span className="font-mono text-xs text-muted-foreground">{project.key}</span>
          </span>
          {project.lastNextStep ? (
            <span className="truncate text-sm text-muted-foreground">
              {strings.dashboard.nextStep(project.lastNextStep)}
            </span>
          ) : null}
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground md:ml-auto md:shrink-0">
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
