import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import type { DocumentDetail } from "@vaaleant/shared";
import { ArrowLeft, FileX, History, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { MarkdownEditor } from "@/components/docs/markdown-editor";
import { useDocumentAutosave } from "@/components/docs/use-autosave";
import type { SaveStatus } from "@/components/docs/use-autosave";
import { VersionPanel } from "@/components/docs/version-panel";
import { EmptyState } from "@/components/empty-state";
import { ErrorState, errorMessage } from "@/components/error-state";
import { Markdown } from "@/components/markdown";
import { Alert } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { api, ApiRequestError, send } from "@/lib/api";
import { cn } from "@/lib/cn";
import { documentQuery, projectQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { Icon } from "@/components/ui/icon";

/*
 * Document editor (RIZ-110, RIZ-113, RIZ-114): markdown source with a "/" block menu, preview or
 * side-by-side view, autosave with a visible status, version history (RIZ-111) and the cards that
 * use this document (RIZ-119).
 */
export const Route = createFileRoute("/_app/p/$projectKey/docs/$documentId")({
  loader: async ({ context, params }) => {
    try {
      await context.queryClient.query({
        ...documentQuery(params.projectKey, params.documentId),
        staleTime: "static",
      });
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 404) throw notFound();
      throw error;
    }
  },
  pendingComponent: EditorSkeleton,
  notFoundComponent: DocumentNotFound,
  errorComponent: EditorError,
  component: DocumentPage,
});

type ViewMode = "write" | "preview" | "split";

function DocumentPage() {
  const { projectKey, documentId } = Route.useParams();
  const { data } = useSuspenseQuery(documentQuery(projectKey, documentId));
  // One editor per document: switching documents starts from that document's saved text.
  return <DocumentEditor key={data.id} projectKey={projectKey} initial={data} />;
}

function DocumentEditor({ projectKey, initial }: { projectKey: string; initial: DocumentDetail }) {
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: project } = useSuspenseQuery(projectQuery(projectKey));
  const readOnly = project.status !== "active";
  const doc = useDocumentAutosave(projectKey, initial);
  const [mode, setMode] = useState<ViewMode>("write");
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const endpoint = api.api.v1.projects[":key"].documents[":id"];
  const param = { key: projectKey, id: initial.id };

  const saveVersion = useMutation({
    mutationFn: async () => {
      await doc.flush();
      await send(endpoint.versions.$post({ param }));
    },
    onSuccess: async () => {
      toast.success(strings.documents.versionSaved);
      await queryClient.invalidateQueries({
        queryKey: ["project", projectKey, "document", initial.id, "versions"],
      });
    },
    onError: (error) => {
      toast.error(errorMessage(error, strings.documents.saveFailed), { duration: Infinity });
    },
  });

  const remove = useMutation({
    mutationFn: () => send(endpoint.$delete({ param })),
    onSuccess: async () => {
      setDeleting(false);
      toast.success(strings.documents.deleted);
      queryClient.removeQueries({ queryKey: ["project", projectKey, "document", initial.id] });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["project", projectKey, "documents"] }),
        queryClient.invalidateQueries({ queryKey: ["project", projectKey, "board"] }),
      ]);
      await navigate({
        to: "/p/$projectKey/docs",
        params: { projectKey },
        search: { type: initial.type },
      });
    },
    onError: (error) => {
      setDeleting(false);
      toast.error(errorMessage(error, strings.documents.saveFailed), { duration: Infinity });
    },
  });

  const words = doc.content.trim() ? doc.content.trim().split(/\s+/).length : 0;
  const { cards } = useSuspenseQuery(documentQuery(projectKey, initial.id)).data;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-3">
          <Link to="/p/$projectKey/docs" params={{ projectKey }} search={{ type: initial.type }}>
            <Icon icon={ArrowLeft} />
            {strings.documents.back}
          </Link>
        </Button>
        <Badge variant="outline">{strings.documents.types[initial.type]}</Badge>
        <SaveIndicator status={doc.status} onRetry={doc.retry} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={strings.documents.viewMode}
            className="inline-flex rounded-md bg-muted p-1"
          >
            {(["write", "split", "preview"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                className={cn(
                  "inline-flex h-6 tap-target cursor-pointer items-center rounded-sm px-2 text-sm text-muted-foreground transition-fast aria-pressed:bg-background aria-pressed:text-foreground",
                  option === "split" && "hidden lg:inline-flex",
                )}
                onClick={() => {
                  setMode(option);
                }}
              >
                {strings.documents[option]}
              </button>
            ))}
          </div>
          {readOnly ? null : (
            <Button
              variant="secondary"
              size="sm"
              loading={saveVersion.isPending}
              onClick={() => {
                saveVersion.mutate();
              }}
            >
              {saveVersion.isPending ? null : <Icon icon={Save} />}
              {strings.documents.saveVersion}
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setVersionsOpen(true);
            }}
          >
            <Icon icon={History} />
            {strings.documents.versions}
          </Button>
          {readOnly ? null : (
            <Button
              variant="ghost"
              size="icon"
              aria-label={strings.documents.delete}
              title={strings.documents.delete}
              onClick={() => {
                setDeleting(true);
              }}
            >
              <Icon icon={Trash2} />
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="document-title" className="sr-only">
          {strings.documents.titleInput}
        </label>
        <input
          id="document-title"
          value={doc.title}
          readOnly={readOnly}
          maxLength={200}
          aria-invalid={doc.titleError ? true : undefined}
          aria-describedby={doc.titleError ? "document-title-error" : undefined}
          className="w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-2xl font-semibold transition-fast hover:border-input focus:border-input aria-invalid:border-destructive"
          onChange={(event) => {
            doc.setTitle(event.target.value);
          }}
        />
        {doc.titleError ? (
          <p id="document-title-error" className="px-2 text-sm text-destructive">
            {doc.titleError}
          </p>
        ) : null}
      </div>

      {doc.status === "conflict" ? (
        <Alert variant="warning" role="alert">
          <p>{strings.documents.conflict}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => void doc.takeTheirs()}>
              {strings.documents.useTheirs}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void doc.keepMine()}>
              {strings.documents.keepMine}
            </Button>
          </div>
        </Alert>
      ) : null}
      {doc.status === "too_large" ? (
        <Alert variant="destructive" role="alert">
          <p>{strings.documents.tooLarge}</p>
        </Alert>
      ) : null}

      <div className={cn("grid min-h-0 gap-4", mode === "split" && "lg:grid-cols-2")}>
        {mode !== "preview" ? (
          <MarkdownEditor value={doc.content} onChange={doc.setContent} readOnly={readOnly} />
        ) : null}
        {mode !== "write" ? (
          <div className="min-h-editor rounded-md border border-border p-4">
            <Markdown source={doc.content} />
          </div>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        {strings.documents.words(words)} · {strings.documents.slashHint}
      </p>

      <section
        aria-labelledby="used-in"
        className="flex flex-col gap-2 border-t border-border pt-4"
      >
        <h2 id="used-in" className="text-sm font-medium">
          {strings.documents.usedIn}
        </h2>
        {cards.length === 0 ? (
          <p className="text-sm text-muted-foreground">{strings.documents.notUsed}</p>
        ) : (
          <ul className="flex flex-col">
            {cards.map((card) => (
              <li key={card.id}>
                <Link
                  to="/p/$projectKey/board"
                  params={{ projectKey }}
                  search={{ card: card.number }}
                  className="flex min-h-control-sm items-center gap-2 rounded-md px-1 text-base hover:bg-muted"
                >
                  <span className="font-mono text-xs text-muted-foreground">
                    {projectKey}-{card.number}
                  </span>
                  <span className="truncate">{card.title}</span>
                  {card.columnName ? (
                    <span className="ml-auto shrink-0 text-sm text-muted-foreground">
                      {card.columnName}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <VersionPanel
        projectKey={projectKey}
        documentId={initial.id}
        open={versionsOpen}
        onOpenChange={setVersionsOpen}
        readOnly={readOnly}
        beforeRestore={doc.flush}
        onRestored={(next) => {
          queryClient.setQueryData(documentQuery(projectKey, initial.id).queryKey, next);
          doc.replace(next);
        }}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={strings.documents.deleteTitle}
        body={strings.documents.deleteBody}
        confirmLabel={strings.common.delete}
        pending={remove.isPending}
        onConfirm={() => {
          remove.mutate();
        }}
      />
    </div>
  );
}

function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const text =
    status === "saving"
      ? strings.documents.saving
      : status === "saved"
        ? strings.documents.saved
        : status === "failed"
          ? strings.documents.saveFailed
          : strings.documents.unsaved;
  return (
    <span
      role="status"
      className={cn(
        "inline-flex items-center gap-1 text-sm",
        status === "failed" ? "text-destructive" : "text-muted-foreground",
      )}
    >
      {text}
      {status === "failed" ? (
        <Button variant="ghost" size="sm" onClick={onRetry}>
          {strings.common.retry}
        </Button>
      ) : null}
    </span>
  );
}

function EditorSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-4 py-4 md:px-6" aria-busy="true">
      <span className="sr-only">{strings.common.loading}</span>
      <Skeleton className="h-control w-sidebar" />
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="h-command-list w-full" />
    </div>
  );
}

function DocumentNotFound() {
  const { projectKey } = Route.useParams();
  return (
    <EmptyState
      icon={FileX}
      title={strings.documents.notFoundTitle}
      body={strings.documents.notFoundBody}
      action={
        <Button asChild variant="secondary">
          <Link to="/p/$projectKey/docs" params={{ projectKey }}>
            {strings.documents.back}
          </Link>
        </Button>
      }
    />
  );
}

function EditorError({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <ErrorState
      message={errorMessage(error, strings.documents.loadError)}
      onRetry={() => void router.invalidate()}
    />
  );
}
