import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useState } from "react";
import { formatFullDate, formatRelativeDate } from "@/lib/format-date";
import { latestCommitQuery } from "@/lib/queries";
import { readStored, writeStored } from "@/lib/storage";
import { strings } from "@/strings";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { Icon } from "@/components/ui/icon";

const dismissKey = (projectKey: string) => `jejak-resume-dismissed:${projectKey}`;

/**
 * "Terakhir kamu di sini" (RIZ-124): the last position and next step of the newest commit, on top
 * of the board. Hiding it lasts until the next commit (the dismissal stores the commit id).
 * No commit, no banner.
 */
export function ResumeBanner({ projectKey }: { projectKey: string }) {
  const latest = useQuery(latestCommitQuery(projectKey));
  const [dismissed, setDismissed] = useState(() => readStored(dismissKey(projectKey)));
  const commit = latest.data?.commit;
  if (!commit || dismissed === commit.id) return null;

  return (
    <Alert aria-labelledby="resume-title" role="region" className="relative pr-12">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span id="resume-title" className="font-medium">
          {strings.progress.resumeTitle}
        </span>
        <time
          dateTime={commit.createdAt}
          title={formatFullDate(commit.createdAt)}
          className="text-sm text-muted-foreground"
        >
          {formatRelativeDate(commit.createdAt)}
        </time>
        {commit.card ? (
          <Link
            to="/p/$projectKey/board"
            params={{ projectKey }}
            search={(previous) => ({ ...previous, new: undefined, card: commit.card?.number })}
            className="inline-flex min-w-0 items-baseline gap-1 text-sm text-primary hover:underline"
          >
            <span className="font-mono text-xs">
              {projectKey}-{commit.card.number}
            </span>
            <span className="truncate">{commit.card.title}</span>
          </Link>
        ) : null}
      </p>
      <dl className="flex flex-col gap-1 md:flex-row md:gap-6">
        <div className="flex min-w-0 flex-1 flex-col">
          <dt className="text-sm text-muted-foreground">{strings.progress.resumeLastPosition}</dt>
          <dd className="break-words whitespace-pre-wrap">{commit.lastPosition}</dd>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <dt className="text-sm text-muted-foreground">{strings.progress.resumeNextStep}</dt>
          <dd className="font-medium break-words whitespace-pre-wrap">{commit.nextStep}</dd>
        </div>
      </dl>
      <Button
        variant="ghost"
        size="icon"
        className="absolute top-2 right-2"
        aria-label={strings.progress.resumeDismiss}
        title={strings.progress.resumeDismiss}
        onClick={() => {
          writeStored(dismissKey(projectKey), commit.id);
          setDismissed(commit.id);
        }}
      >
        <Icon icon={X} />
      </Button>
    </Alert>
  );
}
