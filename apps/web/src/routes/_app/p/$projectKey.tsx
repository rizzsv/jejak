import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, Outlet, useRouter } from "@tanstack/react-router";
import { GitCommitHorizontal, SearchX } from "lucide-react";
import { useEffect, useState } from "react";
import { projectKeySchema } from "@vaaleant/shared";
import { CommitDialog, OPEN_COMMIT_EVENT } from "@/components/commit-dialog";
import { PROJECT_TABS } from "@/components/command-menu";
import { EmptyState } from "@/components/empty-state";
import { ErrorState, errorMessage } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { ColorDot, Kbd, Skeleton, Tooltip } from "@/components/ui/misc";
import { ApiRequestError } from "@/lib/api";
import { formatFullDate, formatRelativeDate } from "@/lib/format-date";
import { projectQuery } from "@/lib/queries";
import { isTypingTarget } from "@/lib/typing-target";
import { strings } from "@/strings";
import { Icon } from "@/components/ui/icon";

export const Route = createFileRoute("/_app/p/$projectKey")({
  loader: async ({ context, params }) => {
    if (!projectKeySchema.safeParse(params.projectKey).success) throw notFound();
    try {
      await context.queryClient.query({ ...projectQuery(params.projectKey), staleTime: "static" });
    } catch (error) {
      // 404 covers both "missing" and "someone else's project"; the API never says which.
      if (error instanceof ApiRequestError && error.status === 404) throw notFound();
      throw error;
    }
  },
  pendingComponent: ProjectHeaderSkeleton,
  notFoundComponent: ProjectNotFound,
  errorComponent: ProjectError,
  component: ProjectLayout,
});

function ProjectLayout() {
  const { projectKey } = Route.useParams();
  const { data: project } = useSuspenseQuery(projectQuery(projectKey));
  const [commitOpen, setCommitOpen] = useState(false);
  const canCommit = project.status === "active";

  // Shift+C anywhere in the project, and the palette / empty states through OPEN_COMMIT_EVENT.
  useEffect(() => {
    if (!canCommit) return undefined;
    const open = () => {
      setCommitOpen(true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "C" || !event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (isTypingTarget(event.target) || document.querySelector("[role=dialog]")) return;
      event.preventDefault();
      open();
    };
    window.addEventListener(OPEN_COMMIT_EVENT, open);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(OPEN_COMMIT_EVENT, open);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [canCommit]);

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex flex-col gap-3 border-b border-border px-4 pt-4 md:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <ColorDot color={project.color} className="size-3" />
          <h1 className="truncate text-xl font-semibold">{project.name}</h1>
          <span className="font-mono text-sm text-muted-foreground">{project.key}</span>
          {project.status === "archived" ? (
            <span className="rounded-md bg-muted px-2 text-xs text-muted-foreground">
              {strings.project.archived}
            </span>
          ) : null}
          {canCommit ? (
            <Tooltip
              side="bottom"
              content={
                <span className="flex items-center gap-1">
                  {strings.progress.open}{" "}
                  <Kbd className="border-background/40 text-background">
                    {strings.progress.shortcut}
                  </Kbd>
                </span>
              }
            >
              <Button
                size="sm"
                className="ml-auto"
                aria-keyshortcuts="Shift+C"
                onClick={() => {
                  setCommitOpen(true);
                }}
              >
                <Icon icon={GitCommitHorizontal} />
                {strings.progress.open}
              </Button>
            </Tooltip>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">
          {project.lastCommitAt ? (
            <time dateTime={project.lastCommitAt} title={formatFullDate(project.lastCommitAt)}>
              {strings.project.lastCommit(formatRelativeDate(project.lastCommitAt))}
            </time>
          ) : (
            strings.project.noCommitYet
          )}
        </p>
        <nav aria-label={strings.project.tabs} className="-mb-px flex gap-4 overflow-x-auto">
          {PROJECT_TABS.map((tab) => (
            <Link
              key={tab.to}
              to={tab.to}
              params={{ projectKey }}
              className="flex h-control tap-target items-center gap-2 border-b-2 border-transparent text-base text-muted-foreground transition-fast hover:text-foreground data-[status=active]:border-primary data-[status=active]:font-medium data-[status=active]:text-foreground"
            >
              <tab.icon className="size-4" aria-hidden="true" />
              {tab.label}
            </Link>
          ))}
        </nav>
      </header>
      <section className="flex flex-1 flex-col">
        <Outlet />
      </section>
      {canCommit ? (
        <CommitDialog projectKey={projectKey} open={commitOpen} onOpenChange={setCommitOpen} />
      ) : null}
    </div>
  );
}

function ProjectHeaderSkeleton() {
  return (
    <div className="flex flex-col gap-3 border-b border-border p-4 md:px-6" aria-busy="true">
      <span className="sr-only">{strings.common.loading}</span>
      <Skeleton className="h-6 w-sidebar" />
      <Skeleton className="h-4 w-drawer max-w-full" />
      <Skeleton className="h-control w-sidebar" />
    </div>
  );
}

function ProjectNotFound() {
  return (
    <EmptyState
      icon={SearchX}
      title={strings.project.notFoundTitle}
      body={strings.project.notFoundBody}
      action={
        <Button asChild variant="secondary">
          <Link to="/">{strings.project.backToProjects}</Link>
        </Button>
      }
    />
  );
}

function ProjectError({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <ErrorState
      message={errorMessage(error, strings.project.loadError)}
      onRetry={() => void router.invalidate()}
    />
  );
}
