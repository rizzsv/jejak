import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { createCardInputSchema, formatCardRef } from "@vaaleant/shared";
import { useState } from "react";
import type { SyntheticEvent } from "react";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api";
import { boardQuery, projectsQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { errorMessage } from "./error-state";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Label as FieldLabel } from "./ui/label";
import { ColorDot, Skeleton } from "./ui/misc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

/**
 * "Card baru" from the palette (RIZ-106): pick the project and the column, type a title. The card
 * is created where it was asked for, without leaving the current screen; the toast opens it.
 */
export function NewCardDialog({
  defaultProjectKey,
  onClose,
}: {
  /** The project on screen, if any: it is chosen first. */
  defaultProjectKey: string | undefined;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const projects = useQuery(projectsQuery);
  const items = projects.data?.items ?? [];
  const fallbackKey =
    items.find((project) => project.key === defaultProjectKey)?.key ?? items[0]?.key ?? "";
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const projectKey = chosenKey ?? fallbackKey;
  const board = useQuery({ ...boardQuery(projectKey), enabled: projectKey !== "" });
  const [chosenColumn, setChosenColumn] = useState<string | null>(null);
  const columns = board.data?.columns ?? [];
  const columnId = columns.some((column) => column.id === chosenColumn)
    ? (chosenColumn ?? "")
    : (columns[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (input: { key: string; columnId: string; title: string }) =>
      unwrap(
        api.api.v1.projects[":key"].cards.$post({
          param: { key: input.key },
          json: { columnId: input.columnId, title: input.title },
        }),
      ),
    onSuccess: async (card, input) => {
      const ref = formatCardRef(input.key, card.number);
      toast.success(strings.newCard.created(ref), {
        action: {
          label: strings.newCard.open,
          onClick: () =>
            void navigate({
              to: "/p/$projectKey/board",
              params: { projectKey: input.key },
              search: { card: ref },
            }),
        },
      });
      onClose();
      await queryClient.invalidateQueries({ queryKey: boardQuery(input.key).queryKey });
    },
    onError: (failure) => {
      setError(errorMessage(failure, strings.board.addCardFailed));
    },
  });

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    const parsed = createCardInputSchema.shape.title.safeParse(title);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? strings.board.addCardFailed);
      return;
    }
    if (projectKey === "" || columnId === "") return;
    setError(null);
    create.mutate({ key: projectKey, columnId, title: parsed.data });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="flex flex-col gap-4"
        onOpenAutoFocus={(event) => {
          // Project and column are already chosen; start at the title.
          const field = document.getElementById("new-card-title");
          if (field) {
            event.preventDefault();
            field.focus();
          }
        }}
      >
        <DialogTitle>{strings.newCard.title}</DialogTitle>
        <DialogDescription>{strings.newCard.description}</DialogDescription>
        {projects.isPending ? (
          <Skeleton className="h-control w-full" />
        ) : items.length === 0 ? (
          <p className="text-base text-muted-foreground">{strings.newCard.noProjects}</p>
        ) : (
          <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor="new-card-project">{strings.newCard.project}</FieldLabel>
                <Select
                  value={projectKey}
                  onValueChange={(key) => {
                    setChosenKey(key);
                    setChosenColumn(null);
                  }}
                >
                  <SelectTrigger id="new-card-project">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((project) => (
                      <SelectItem key={project.key} value={project.key}>
                        <span className="inline-flex min-w-0 items-center gap-2">
                          <ColorDot color={project.color} />
                          <span className="truncate">{project.name}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor="new-card-column">{strings.card.column}</FieldLabel>
                {board.isPending ? (
                  <Skeleton className="h-control w-full" />
                ) : (
                  <Select value={columnId} onValueChange={setChosenColumn}>
                    <SelectTrigger id="new-card-column">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {columns.map((column) => (
                        <SelectItem key={column.id} value={column.id}>
                          {column.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <FieldLabel htmlFor="new-card-title">{strings.card.title}</FieldLabel>
              <Input
                id="new-card-title"
                value={title}
                maxLength={200}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "new-card-error" : undefined}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setError(null);
                }}
              />
              {error ? (
                <p id="new-card-error" role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                {strings.common.cancel}
              </Button>
              <Button type="submit" loading={create.isPending} disabled={columnId === ""}>
                {strings.newCard.submit}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
