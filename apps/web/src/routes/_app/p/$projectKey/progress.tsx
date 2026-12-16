import {
  useMutation,
  useQueryClient,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import type { ProgressCommit } from "@vaaleant/shared";
import { GitCommitHorizontal, History, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { CommitDialog, requestCommitDialog } from "@/components/commit-dialog";
import { EmptyState } from "@/components/empty-state";
import { ErrorState, errorMessage } from "@/components/error-state";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { api, send } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDayHeading, formatFullDate, formatTime, localDayKey } from "@/lib/format-date";
import { commitPagesQuery, projectQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { Icon } from "@/components/ui/icon";

/*
 * Progress timeline (RIZ-123): every commit, newest first, grouped by day. A commit can be edited
 * or deleted for 24 hours (RIZ-121); after that it is history.
 */
export const Route = createFileRoute("/_app/p/$projectKey/progress")({
  loader: ({ context, params }) =>
    context.queryClient.infiniteQuery({
      ...commitPagesQuery(params.projectKey),
      staleTime: "static",
    }),
  pendingComponent: TimelineSkeleton,
  errorComponent: TimelineError,
  component: ProgressTimeline,
});

function groupByDay(commits: ProgressCommit[]) {
  const groups: { day: string; heading: string; items: ProgressCommit[] }[] = [];
  for (const commit of commits) {
    const day = localDayKey(commit.createdAt);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(commit);
    else groups.push({ day, heading: formatDayHeading(commit.createdAt), items: [commit] });
  }
  return groups;
}

function ProgressTimeline() {
  const { projectKey } = Route.useParams();
  const { data: project } = useSuspenseQuery(projectQuery(projectKey));
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } =
    useSuspenseInfiniteQuery(commitPagesQuery(projectKey));
  const commits = data.pages.flatMap((page) => page.items);
  const [editing, setEditing] = useState<ProgressCommit | null>(null);
  const [deleting, setDeleting] = useState<ProgressCommit | null>(null);
  const queryClient = useQueryClient();
  const canWrite = project.status === "active";

  const remove = useMutation({
    mutationFn: (id: string) =>
      send(api.api.v1.projects[":key"].commits[":id"].$delete({ param: { key: projectKey, id } })),
    onSuccess: async () => {
      setDeleting(null);
      toast.success(strings.progress.deleted);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["project", projectKey], exact: true }),
        queryClient.invalidateQueries({ queryKey: ["project", projectKey, "commits"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
      ]);
    },
    onError: (error) => {
      setDeleting(null);
      toast.error(errorMessage(error, strings.progress.deleteFailed), { duration: Infinity });
    },
  });

  if (commits.length === 0) {
    return (
      <EmptyState
        icon={History}
        title={strings.progress.emptyTitle}
        body={strings.progress.emptyBody}
        action={
          canWrite ? (
            <Button onClick={requestCommitDialog}>
              <Icon icon={GitCommitHorizontal} />
              {strings.progress.open}
            </Button>
          ) : undefined
        }
      />
    );
  }

  const now = Date.now();

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6">
      <h2 className="sr-only">{strings.progress.timelineLabel}</h2>
      {groupByDay(commits).map((group) => (
        <section key={group.day} aria-labelledby={`day-${group.day}`} className="flex flex-col">
          <h3
            id={`day-${group.day}`}
            className="sticky top-0 z-10 bg-background py-2 text-sm font-medium text-muted-foreground"
          >
            {group.heading}
          </h3>
          <ol className="flex flex-col border-l border-border">
            {group.items.map((commit) => (
              <TimelineItem
                key={commit.id}
                commit={commit}
                projectKey={projectKey}
                editable={canWrite && new Date(commit.editableUntil).getTime() > now}
                onEdit={() => {
                  setEditing(commit);
                }}
                onDelete={() => {
                  setDeleting(commit);
                }}
              />
            ))}
          </ol>
        </section>
      ))}

      {isFetchNextPageError ? (
        <p role="alert" className="text-sm text-destructive">
          {strings.progress.loadError}
        </p>
      ) : null}
      {hasNextPage ? (
        <Button
          variant="secondary"
          className="self-start"
          loading={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {strings.progress.loadMore}
        </Button>
      ) : null}

      <CommitDialog
        projectKey={projectKey}
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        editing={editing}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={strings.progress.deleteTitle}
        body={strings.progress.deleteBody}
        confirmLabel={strings.common.delete}
        pending={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id);
        }}
      />
    </div>
  );
}

function TimelineItem({
  commit,
  projectKey,
  editable,
  onEdit,
  onDelete,
}: {
  commit: ProgressCommit;
  projectKey: string;
  editable: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="relative flex flex-col gap-3 py-3 pl-6">
      <span
        aria-hidden="true"
        className="absolute top-4 -left-1 size-2 rounded-full border border-background bg-primary"
      />
      <div className="flex flex-wrap items-center gap-2">
        <time
          dateTime={commit.createdAt}
          title={formatFullDate(commit.createdAt)}
          className="font-mono text-sm text-muted-foreground"
        >
          {formatTime(commit.createdAt)}
        </time>
        {commit.card ? (
          <Link
            to="/p/$projectKey/board"
            params={{ projectKey }}
            search={{ card: commit.card.number }}
            className="inline-flex min-w-0 items-center gap-1 rounded-md text-sm text-primary hover:underline"
          >
            <span className="font-mono text-xs">
              {projectKey}-{commit.card.number}
            </span>
            <span className="truncate">{commit.card.title}</span>
          </Link>
        ) : null}
        {editable ? (
          <span className="ml-auto flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${strings.common.edit} commit ${formatTime(commit.createdAt)}`}
              title={strings.progress.editableUntil(formatFullDate(commit.editableUntil))}
              onClick={onEdit}
            >
              <Icon icon={Pencil} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${strings.common.delete} commit ${formatTime(commit.createdAt)}`}
              onClick={onDelete}
            >
              <Icon icon={Trash2} />
            </Button>
          </span>
        ) : null}
      </div>
      <dl className="flex flex-col gap-2 text-base">
        <CommitField label={strings.progress.done} value={commit.done} />
        <CommitField label={strings.progress.lastPosition} value={commit.lastPosition} />
        <CommitField label={strings.progress.nextStep} value={commit.nextStep} strong />
        {commit.blocker ? (
          <CommitField
            label={<Badge variant="warning">{strings.progress.blocker}</Badge>}
            value={commit.blocker}
          />
        ) : null}
      </dl>
    </li>
  );
}

function CommitField({
  label,
  value,
  strong = false,
}: {
  label: ReactNode;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("break-words whitespace-pre-wrap", strong && "font-medium")}>{value}</dd>
    </div>
  );
}

function TimelineSkeleton() {
  return (
    <div className="flex w-full max-w-3xl flex-col gap-4 px-4 py-6 md:px-6" aria-busy="true">
      <span className="sr-only">{strings.common.loading}</span>
      <Skeleton className="h-4 w-1/4" />
      {[0, 1, 2].map((item) => (
        <div key={item} className="flex flex-col gap-2 border-l border-border pl-6">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

function TimelineError({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <ErrorState
      message={errorMessage(error, strings.progress.loadError)}
      onRetry={() => void router.invalidate()}
    />
  );
}
