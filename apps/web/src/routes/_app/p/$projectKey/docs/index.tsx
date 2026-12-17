import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { createDocumentInputSchema, documentTypeSchema } from "@vaaleant/shared";
import type { DocumentSummary, DocumentType } from "@vaaleant/shared";
import { FileText, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { z } from "zod";
import { EmptyState } from "@/components/empty-state";
import { ErrorState, errorMessage } from "@/components/error-state";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, unwrap } from "@/lib/api";
import { formatFullDate, formatRelativeDate } from "@/lib/format-date";
import { apiFieldErrors, zodFieldErrors } from "@/lib/form-errors";
import type { FieldErrors } from "@/lib/form-errors";
import { documentsQuery, projectQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { Icon } from "@/components/ui/icon";

/*
 * Document list (RIZ-110, RIZ-112): PRD, ERD and Docs as tabs, newest change first. The tab is a
 * URL search param so it survives reloads and the back button.
 */
export const Route = createFileRoute("/_app/p/$projectKey/docs/")({
  validateSearch: z.object({
    type: documentTypeSchema.optional().catch(undefined),
    /** "document" opens the create dialog once, from the palette (RIZ-96). */
    new: z.literal("document").optional().catch(undefined),
  }),
  loader: ({ context, params }) =>
    context.queryClient.query({ ...documentsQuery(params.projectKey), staleTime: "static" }),
  pendingComponent: ListSkeleton,
  errorComponent: ListError,
  component: DocumentList,
});

function DocumentList() {
  const { projectKey } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: project } = useSuspenseQuery(projectQuery(projectKey));
  const { data } = useSuspenseQuery(documentsQuery(projectKey));
  const [creating, setCreating] = useState(false);
  const type = search.type ?? "prd";
  const items = data.items.filter((doc) => doc.type === type);
  const canWrite = project.status === "active";
  const typeName = strings.documents.types[type];

  useEffect(() => {
    if (search.new !== "document") return;
    if (canWrite) setCreating(true);
    void navigate({ search: (previous) => ({ ...previous, new: undefined }), replace: true });
  }, [search.new, canWrite, navigate]);

  return (
    <div className="flex w-full max-w-4xl flex-col gap-4 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={type}
          onValueChange={(value) => {
            const parsed = documentTypeSchema.safeParse(value);
            if (parsed.success) void navigate({ search: { type: parsed.data }, replace: true });
          }}
        >
          <TabsList aria-label={strings.documents.typesLabel}>
            {documentTypeSchema.options.map((option) => (
              <TabsTrigger key={option} value={option}>
                {strings.documents.types[option]}
                <span className="text-xs text-muted-foreground">
                  {data.items.filter((doc) => doc.type === option).length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {canWrite ? (
          <Button
            size="sm"
            className="ml-auto"
            onClick={() => {
              setCreating(true);
            }}
          >
            <Icon icon={Plus} />
            {strings.documents.create}
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={strings.documents.emptyTitle(typeName)}
          body={strings.documents.emptyBody}
          action={
            canWrite ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setCreating(true);
                }}
              >
                {strings.documents.create}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul
          aria-label={strings.documents.listLabel(typeName)}
          className="flex flex-col divide-y divide-border rounded-md border border-border"
        >
          {items.map((doc) => (
            <li key={doc.id}>
              <DocumentRow doc={doc} projectKey={projectKey} />
            </li>
          ))}
        </ul>
      )}

      <CreateDocumentDialog
        projectKey={projectKey}
        type={type}
        open={creating}
        onOpenChange={setCreating}
      />
    </div>
  );
}

function DocumentRow({ doc, projectKey }: { doc: DocumentSummary; projectKey: string }) {
  return (
    <Link
      to="/p/$projectKey/docs/$documentId"
      params={{ projectKey, documentId: doc.id }}
      className="flex tap-target min-h-control items-center gap-3 px-3 py-2 transition-fast hover:bg-muted"
    >
      <Icon icon={FileText} className="text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate text-base font-medium">{doc.title}</span>
      <time
        dateTime={doc.updatedAt}
        title={formatFullDate(doc.updatedAt)}
        className="shrink-0 text-sm text-muted-foreground"
      >
        {strings.documents.updated(formatRelativeDate(doc.updatedAt))}
      </time>
    </Link>
  );
}

function CreateDocumentDialog({
  projectKey,
  type,
  open,
  onOpenChange,
}: {
  projectKey: string;
  type: DocumentType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);

  const close = (next: boolean) => {
    if (!next) {
      setTitle("");
      setErrors({});
      setFailure(null);
    }
    onOpenChange(next);
  };

  const create = useMutation({
    mutationFn: (input: ReturnType<typeof createDocumentInputSchema.parse>) =>
      unwrap(
        api.api.v1.projects[":key"].documents.$post({ param: { key: projectKey }, json: input }),
      ),
    onSuccess: async (doc) => {
      queryClient.setQueryData(["project", projectKey, "document", doc.id], doc);
      await queryClient.invalidateQueries({ queryKey: ["project", projectKey, "documents"] });
      close(false);
      await navigate({
        to: "/p/$projectKey/docs/$documentId",
        params: { projectKey, documentId: doc.id },
      });
    },
    onError: (error) => {
      const fields = apiFieldErrors(error);
      setErrors(fields);
      if (Object.keys(fields).length === 0) {
        setFailure(errorMessage(error, strings.documents.createFailed));
      }
    },
  });

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    setFailure(null);
    const parsed = createDocumentInputSchema.safeParse({ type, title });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    create.mutate(parsed.data);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 pr-8">
          <DialogTitle>
            {strings.documents.createTitle} {strings.documents.types[type]}
          </DialogTitle>
          <DialogDescription>{strings.documents.createDescription}</DialogDescription>
        </div>
        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          <Field label={strings.documents.titleLabel} error={errors.title}>
            {(control) => (
              <Input
                {...control}
                value={title}
                maxLength={200}
                autoComplete="off"
                placeholder={strings.documents.titlePlaceholder}
                onChange={(event) => {
                  setTitle(event.target.value);
                  if (errors.title) setErrors({});
                }}
              />
            )}
          </Field>
          {failure ? (
            <Alert variant="destructive" role="alert">
              <p>{failure}</p>
            </Alert>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                close(false);
              }}
            >
              {strings.common.cancel}
            </Button>
            <Button type="submit" loading={create.isPending}>
              {strings.documents.create}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ListSkeleton() {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-4 px-4 py-6 md:px-6" aria-busy="true">
      <span className="sr-only">{strings.common.loading}</span>
      <Skeleton className="h-control w-sidebar" />
      <div className="flex flex-col divide-y divide-border rounded-md border border-border">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex h-control items-center gap-3 px-3">
            <Skeleton className="size-4" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="ml-auto h-4 w-1/4" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ListError({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <ErrorState
      message={errorMessage(error, strings.documents.loadError)}
      onRetry={() => void router.invalidate()}
    />
  );
}
