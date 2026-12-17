import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  notFound,
  Outlet,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import type { Project } from "@vaaleant/shared";
import { projectKeySchema } from "@vaaleant/shared";
import {
  Archive,
  ArchiveRestore,
  FilePlus,
  GitCommitHorizontal,
  Pencil,
  SearchX,
  SquarePlus,
} from "lucide-react";
import { useEffect, useState } from "react";
import { CommitDialog, OPEN_COMMIT_EVENT } from "@/components/commit-dialog";
import { PROJECT_TABS, ShortcutKeys } from "@/components/command-menu";
import { EmptyState } from "@/components/empty-state";
import { ErrorState, errorMessage } from "@/components/error-state";
import { Hint } from "@/components/hint";
import { ProjectActionsMenu, ProjectDialogs } from "@/components/project-actions";
import type { ProjectDialog } from "@/components/project-actions";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ColorDot, Skeleton, Tooltip } from "@/components/ui/misc";
import { ApiRequestError } from "@/lib/api";
import { useRegisterCommands } from "@/lib/commands";
import type { AppCommand } from "@/lib/commands";
import { formatFullDate, formatRelativeDate } from "@/lib/format-date";
import { useHint } from "@/lib/hints";
import { useSetProjectStatus } from "@/lib/project-actions";
import { boardQuery, projectQuery } from "@/lib/queries";
import { ariaKeyShortcuts, useShortcut } from "@/lib/shortcuts";
import { strings } from "@/strings";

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

/**
 * Project shell (RIZ-93): header with name, key, last commit, the "…" menu and "Commit progress",
 * then the Board / Dokumen / Progress tabs. Registers the project's shortcuts and palette
 * commands while it is open (RIZ-96, RIZ-97).
 */
function ProjectLayout() {
  const { projectKey } = Route.useParams();
  const { data: project } = useSuspenseQuery(projectQuery(projectKey));
  const [commitOpen, setCommitOpen] = useState(false);
  const [dialog, setDialog] = useState<ProjectDialog>(null);
  const setStatus = useSetProjectStatus();
  const canCommit = project.status === "active";

  // The palette and empty states open the commit form through OPEN_COMMIT_EVENT.
  useEffect(() => {
    if (!canCommit) return undefined;
    const open = () => {
      setCommitOpen(true);
    };
    window.addEventListener(OPEN_COMMIT_EVENT, open);
    return () => {
      window.removeEventListener(OPEN_COMMIT_EVENT, open);
    };
  }, [canCommit]);

  useShortcut(
    "commit",
    () => {
      setCommitOpen(true);
    },
    canCommit,
  );
  useProjectNavigation(project, {
    openCommit: () => {
      setCommitOpen(true);
    },
    openEdit: () => {
      setDialog("edit");
    },
    setStatus: (status) => {
      setStatus.mutate({ project, status });
    },
  });

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex flex-col gap-3 border-b border-border px-4 pt-4 md:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <ColorDot color={project.color} className="size-3" />
          <h1 className="min-w-0 truncate text-xl font-semibold">{project.name}</h1>
          <span className="font-mono text-sm text-muted-foreground">{project.key}</span>
          {project.status === "archived" ? (
            <span className="rounded-md bg-muted px-2 text-xs text-muted-foreground">
              {strings.project.archived}
            </span>
          ) : null}
          <div className="ml-auto flex items-center gap-1">
            {canCommit ? (
              <Tooltip
                side="bottom"
                content={
                  <span className="flex items-center gap-2">
                    {strings.progress.open}
                    <ShortcutKeys id="commit" className="flex items-center gap-1 text-background" />
                  </span>
                }
              >
                <Button
                  size="sm"
                  aria-keyshortcuts={ariaKeyShortcuts("commit")}
                  onClick={() => {
                    setCommitOpen(true);
                  }}
                >
                  <Icon icon={GitCommitHorizontal} />
                  {strings.progress.open}
                </Button>
              </Tooltip>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                loading={setStatus.isPending}
                onClick={() => {
                  setStatus.mutate({ project, status: "active" });
                }}
              >
                <Icon icon={ArchiveRestore} />
                {strings.projectActions.restore}
              </Button>
            )}
            <ProjectActionsMenu project={project} onOpenDialog={setDialog} />
          </div>
        </div>
        {project.description ? (
          <p className="max-w-prose text-sm text-muted-foreground">{project.description}</p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          {project.lastCommitAt ? (
            <time dateTime={project.lastCommitAt} title={formatFullDate(project.lastCommitAt)}>
              {strings.project.lastCommit(formatRelativeDate(project.lastCommitAt))}
            </time>
          ) : (
            strings.project.noCommitYet
          )}
        </p>
        {canCommit ? <CommitHint project={project} /> : null}
        <nav aria-label={strings.project.tabs} className="-mb-px flex gap-4 overflow-x-auto">
          {PROJECT_TABS.map((tab) => (
            <Link
              key={tab.to}
              to={tab.to}
              params={{ projectKey }}
              aria-keyshortcuts={ariaKeyShortcuts(tab.shortcut)}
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
      <ProjectDialogs
        project={project}
        dialog={dialog}
        onClose={() => {
          setDialog(null);
        }}
      />
    </div>
  );
}

/** G B / G D / G P and the project's palette commands, shown first in the palette. */
function useProjectNavigation(
  project: Project,
  actions: {
    openCommit: () => void;
    openEdit: () => void;
    setStatus: (status: Project["status"]) => void;
  },
) {
  const navigate = useNavigate();
  const params = { projectKey: project.key };
  const active = project.status === "active";

  useShortcut("goBoard", () => void navigate({ to: "/p/$projectKey/board", params }));
  useShortcut("goDocs", () => void navigate({ to: "/p/$projectKey/docs", params }));
  useShortcut("goProgress", () => void navigate({ to: "/p/$projectKey/progress", params }));

  const commands: AppCommand[] = [
    ...(active
      ? [
          {
            id: "project-commit",
            label: strings.progress.open,
            group: "project",
            icon: <Icon icon={GitCommitHorizontal} />,
            shortcut: "commit",
            run: actions.openCommit,
          } satisfies AppCommand,
          {
            id: "project-new-card",
            label: strings.command.newCard,
            group: "project",
            icon: <Icon icon={SquarePlus} />,
            shortcut: "newCard",
            run: () =>
              void navigate({ to: "/p/$projectKey/board", params, search: { new: "card" } }),
          } satisfies AppCommand,
          {
            id: "project-new-document",
            label: strings.command.newDocument,
            group: "project",
            icon: <Icon icon={FilePlus} />,
            run: () =>
              void navigate({ to: "/p/$projectKey/docs", params, search: { new: "document" } }),
          } satisfies AppCommand,
        ]
      : []),
    ...PROJECT_TABS.map((tab): AppCommand => ({
      id: `project-tab-${tab.to}`,
      label: strings.command.goTo(tab.label),
      group: "project",
      icon: <tab.icon aria-hidden="true" />,
      shortcut: tab.shortcut,
      run: () => void navigate({ to: tab.to, params }),
    })),
    active
      ? {
          id: "project-edit",
          label: strings.command.editProject,
          group: "project",
          icon: <Icon icon={Pencil} />,
          run: actions.openEdit,
        }
      : {
          id: "project-restore",
          label: strings.command.restoreProject,
          group: "project",
          icon: <Icon icon={ArchiveRestore} />,
          run: () => {
            actions.setStatus("active");
          },
        },
    ...(active
      ? [
          {
            id: "project-archive",
            label: strings.command.archiveProject,
            group: "project",
            icon: <Icon icon={Archive} />,
            run: () => {
              actions.setStatus("archived");
            },
          } satisfies AppCommand,
        ]
      : []),
  ];
  useRegisterCommands("project", commands);
}

/**
 * After the first card, one line next to "Commit progress" says what it is for (RIZ-98). Shown
 * until closed or until the first commit. Reads the board from the cache only: the hint belongs to
 * the moment right after adding a card, which happens on the board.
 */
function CommitHint({ project }: { project: Project }) {
  const hint = useHint("commit-progress");
  const board = useQuery({ ...boardQuery(project.key), enabled: false });
  const hasCards = (board.data?.cards.length ?? 0) > 0;
  if (!hint.visible || !hasCards || project.lastCommitAt !== null) return null;
  return (
    <Hint className="self-start" onDismiss={hint.dismiss}>
      {strings.hints.commitProgress}
    </Hint>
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
