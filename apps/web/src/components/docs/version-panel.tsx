import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DocumentDetail } from "@vaaleant/shared";
import { History, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatFullDate, formatRelativeDate } from "@/lib/format-date";
import { versionQuery, versionsQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { ErrorState, errorMessage } from "../error-state";
import { Markdown } from "../markdown";
import { ConfirmDialog } from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogDescription, DialogTitle } from "../ui/dialog";
import { Skeleton } from "../ui/misc";
import { SidePanelContent } from "../ui/sheet";
import { Icon } from "@/components/ui/icon";

/**
 * Version history (RIZ-111): newest first with author and time, the selected version's text,
 * and "Pulihkan versi ini". Restoring saves the current text as a version first.
 */
export function VersionPanel({
  projectKey,
  documentId,
  open,
  onOpenChange,
  readOnly,
  beforeRestore,
  onRestored,
}: {
  projectKey: string;
  documentId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readOnly: boolean;
  /** Saves pending edits so the restore snapshot includes them. */
  beforeRestore: () => Promise<void>;
  onRestored: (document: DocumentDetail) => void;
}) {
  const queryClient = useQueryClient();
  const versions = useQuery({ ...versionsQuery(projectKey, documentId), enabled: open });
  const [selected, setSelected] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const selectedId = selected ?? versions.data?.items[0]?.id ?? null;
  const version = useQuery({
    ...versionQuery(projectKey, documentId, selectedId ?? ""),
    enabled: open && selectedId !== null,
  });

  const restore = useMutation({
    mutationFn: async (versionId: string) => {
      await beforeRestore();
      return unwrap(
        api.api.v1.projects[":key"].documents[":id"].versions[":versionId"].restore.$post({
          param: { key: projectKey, id: documentId, versionId },
        }),
      );
    },
    onSuccess: async (document) => {
      setConfirming(false);
      onRestored(document);
      onOpenChange(false);
      toast.success(strings.documents.restored);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: versionsQuery(projectKey, documentId).queryKey }),
        queryClient.invalidateQueries({ queryKey: ["project", projectKey, "documents"] }),
      ]);
    },
    onError: (error) => {
      setConfirming(false);
      toast.error(errorMessage(error, strings.documents.saveFailed), { duration: Infinity });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SidePanelContent className="lg:w-3xl lg:max-w-full">
        <header className="flex h-header shrink-0 items-center gap-2 border-b border-border px-4">
          <Icon icon={History} className="text-muted-foreground" />
          <DialogTitle className="text-base font-semibold">
            {strings.documents.versions}
          </DialogTitle>
          <DialogDescription className="sr-only">{strings.documents.noVersions}</DialogDescription>
          <DialogClose asChild>
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto"
              aria-label={strings.common.close}
            >
              <Icon icon={X} />
            </Button>
          </DialogClose>
        </header>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="shrink-0 border-b border-border md:w-sidebar md:overflow-y-auto md:border-r md:border-b-0">
            {versions.isPending ? (
              <div className="flex flex-col gap-2 p-3" aria-busy="true">
                <Skeleton className="h-control w-full" />
                <Skeleton className="h-control w-full" />
              </div>
            ) : versions.isError ? (
              <ErrorState
                message={errorMessage(versions.error, strings.documents.versionLoadError)}
                onRetry={() => void versions.refetch()}
              />
            ) : versions.data.items.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">{strings.documents.noVersions}</p>
            ) : (
              <ul
                className="flex max-h-sidebar flex-col overflow-y-auto p-2 md:max-h-none"
                aria-label={strings.documents.versions}
              >
                {versions.data.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={item.id === selectedId ? "true" : undefined}
                      className={cn(
                        "flex tap-target w-full cursor-pointer flex-col items-start gap-1 rounded-md px-2 py-2 text-left transition-fast hover:bg-muted",
                        item.id === selectedId && "bg-muted",
                      )}
                      onClick={() => {
                        setSelected(item.id);
                      }}
                    >
                      <time
                        dateTime={item.createdAt}
                        title={formatFullDate(item.createdAt)}
                        className="text-base"
                      >
                        {formatFullDate(item.createdAt)}
                      </time>
                      <span className="text-sm text-muted-foreground">
                        {strings.documents.versionBy(
                          item.authorName,
                          formatRelativeDate(item.createdAt),
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex min-h-0 flex-1 flex-col">
            {selectedId === null ? null : version.isPending ? (
              <div className="flex flex-col gap-2 p-4" aria-busy="true">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : version.isError ? (
              <ErrorState
                message={errorMessage(version.error, strings.documents.versionLoadError)}
                onRetry={() => void version.refetch()}
              />
            ) : (
              <>
                {readOnly ? null : (
                  <div className="flex shrink-0 justify-end border-b border-border p-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setConfirming(true);
                      }}
                    >
                      <Icon icon={RotateCcw} />
                      {strings.documents.restore}
                    </Button>
                  </div>
                )}
                <div className="flex-1 overflow-y-auto p-4">
                  <Markdown source={version.data.content} />
                </div>
              </>
            )}
          </div>
        </div>
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={strings.documents.restoreTitle}
          body={strings.documents.restoreBody}
          confirmLabel={strings.documents.restore}
          pending={restore.isPending}
          onConfirm={() => {
            if (selectedId) restore.mutate(selectedId);
          }}
        />
      </SidePanelContent>
    </Dialog>
  );
}
