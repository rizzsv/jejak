import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  cardPrioritySchema,
  createLabelInputSchema,
  tagColorSchema,
  updateCardInputSchema,
} from "@vaaleant/shared";
import { formatCardRef } from "@vaaleant/shared";
import type { Board, CardDetail, TagColor, UpdateCardInput } from "@vaaleant/shared";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Copy,
  FileText,
  Link2,
  Plus,
  SearchX,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { api, ApiRequestError, send, unwrap } from "@/lib/api";
import { byPosition } from "@/lib/board-order";
import { cn } from "@/lib/cn";
import { copyCardId } from "@/lib/copy-card-id";
import { formatFullDate, formatRelativeDate } from "@/lib/format-date";
import { cardQuery, documentsQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { EmptyState } from "../empty-state";
import { ErrorState, errorMessage } from "../error-state";
import { Markdown } from "../markdown";
import { ConfirmDialog } from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Dialog, DialogClose, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { Label as FieldLabel } from "../ui/label";
import { ColorDot, Skeleton } from "../ui/misc";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { SidePanelContent } from "../ui/sheet";
import { Textarea } from "../ui/textarea";
import { formatDueDate, LabelChip } from "./card-meta";
import { Icon } from "@/components/ui/icon";

/**
 * Card detail (RIZ-105): a side panel on wide screens, full screen on phones. The URL holds the
 * card ID (`?card=JJK-12`) so it survives reloads. Each field saves on its own: text a moment
 * after typing stops (and on leaving the field), the rest on change. A failed save keeps the
 * input and offers a retry. J and K open the next and previous card of the column (board route).
 */
export function CardPanel({
  projectKey,
  number,
  board,
  readOnly,
  onClose,
}: {
  projectKey: string;
  /** Null when the URL names no card of this project: the panel says "not found". */
  number: number | null;
  board: Board;
  readOnly: boolean;
  onClose: () => void;
}) {
  const card = useQuery({ ...cardQuery(projectKey, number ?? 0), enabled: number !== null });
  const id = number === null ? "" : formatCardRef(projectKey, number);
  const notFound = (
    <EmptyState
      icon={SearchX}
      title={strings.card.notFoundTitle}
      body={strings.card.notFoundBody}
    />
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SidePanelContent
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          // Back to the card on the board (the panel was opened from the URL, not a trigger).
          event.preventDefault();
          if (number === null) return;
          document.querySelector<HTMLElement>(`[data-card-number="${String(number)}"]`)?.focus();
        }}
      >
        <header className="flex h-header shrink-0 items-center gap-2 border-b border-border px-4">
          <DialogTitle className="sr-only">
            {number === null ? strings.card.notFoundTitle : strings.card.panelLabel(id)}
          </DialogTitle>
          {number === null ? null : (
            // Click the ID to copy it (RIZ-108); Ctrl+. (Cmd+.) does the same from anywhere.
            <Button
              variant="ghost"
              size="sm"
              className="font-mono text-muted-foreground"
              aria-label={strings.card.copyId(id)}
              title={strings.board.copyId}
              onClick={() => void copyCardId(id)}
            >
              {id}
              <Icon icon={Copy} />
            </Button>
          )}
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
        <div className="flex-1 overflow-y-auto">
          {number === null ? (
            notFound
          ) : card.isPending ? (
            <PanelSkeleton />
          ) : card.isError ? (
            card.error instanceof ApiRequestError && card.error.status === 404 ? (
              notFound
            ) : (
              <ErrorState
                message={errorMessage(card.error, strings.card.loadError)}
                onRetry={() => void card.refetch()}
              />
            )
          ) : (
            <CardEditor
              key={card.data.id}
              card={card.data}
              board={board}
              projectKey={projectKey}
              readOnly={readOnly}
              onClose={onClose}
            />
          )}
        </div>
      </SidePanelContent>
    </Dialog>
  );
}

type SaveState =
  { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "failed"; retry: () => void };

function CardEditor({
  card,
  board,
  projectKey,
  readOnly,
  onClose,
}: {
  card: CardDetail;
  board: Board;
  projectKey: string;
  readOnly: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SaveState>({ kind: "idle" });
  const [confirm, setConfirm] = useState<"archive" | "delete" | null>(null);
  const param = { key: projectKey, number: String(card.number) };
  const cardKey = cardQuery(projectKey, card.number).queryKey;
  const cards = api.api.v1.projects[":key"].cards[":number"];
  const refreshBoard = () =>
    queryClient.invalidateQueries({ queryKey: ["project", projectKey, "board"] });

  const update = useMutation({
    mutationFn: (patch: UpdateCardInput) => unwrap(cards.$patch({ param, json: patch })),
    onMutate: () => {
      setStatus({ kind: "saving" });
    },
    onSuccess: async (next) => {
      queryClient.setQueryData(cardKey, next);
      setStatus({ kind: "saved" });
      await refreshBoard();
    },
    onError: (_error, patch) => {
      setStatus({
        kind: "failed",
        retry: () => {
          update.mutate(patch);
        },
      });
    },
  });

  const save = (patch: UpdateCardInput) => {
    if (readOnly) return;
    const parsed = updateCardInputSchema.safeParse(patch);
    if (parsed.success) update.mutate(parsed.data);
  };

  // "Kolom" puts the card at the bottom of the chosen column: the keyboard-free alternative to
  // dragging (RIZ-103).
  const moveToColumn = useMutation({
    mutationFn: (columnId: string) => {
      const last = board.cards
        .filter((other) => other.columnId === columnId && other.id !== card.id)
        .sort(byPosition)
        .at(-1);
      return unwrap(
        cards.move.$post({
          param,
          json: { columnId, afterId: last?.id ?? null, beforeId: null },
        }),
      );
    },
    onMutate: () => {
      setStatus({ kind: "saving" });
    },
    onSuccess: async () => {
      setStatus({ kind: "saved" });
      await Promise.all([queryClient.invalidateQueries({ queryKey: cardKey }), refreshBoard()]);
    },
    onError: (_error, columnId) => {
      setStatus({
        kind: "failed",
        retry: () => {
          moveToColumn.mutate(columnId);
        },
      });
    },
  });

  const remove = useMutation({
    mutationFn: (action: "archive" | "delete") =>
      action === "archive" ? send(cards.archive.$post({ param })) : send(cards.$delete({ param })),
    onSuccess: async (_result, action) => {
      setConfirm(null);
      onClose();
      toast.success(action === "archive" ? strings.card.archived : strings.card.deleted);
      queryClient.removeQueries({ queryKey: cardKey });
      await refreshBoard();
    },
    onError: (error) => {
      setConfirm(null);
      toast.error(errorMessage(error, strings.card.actionFailed), { duration: Infinity });
    },
  });

  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="flex flex-col gap-2">
        <TitleField
          card={card}
          readOnly={readOnly}
          onSave={(title) => {
            save({ title });
          }}
        />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 text-sm text-muted-foreground">
          <time dateTime={card.createdAt} title={formatFullDate(card.createdAt)}>
            {strings.card.created(formatRelativeDate(card.createdAt))}
          </time>
          <SaveStatus state={status} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="card-column">{strings.card.column}</FieldLabel>
          <Select
            value={card.columnId}
            disabled={readOnly}
            onValueChange={(columnId) => {
              if (columnId !== card.columnId) moveToColumn.mutate(columnId);
            }}
          >
            <SelectTrigger id="card-column">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {board.columns.map((column) => (
                <SelectItem key={column.id} value={column.id}>
                  {column.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="card-priority">{strings.priority.label}</FieldLabel>
          <Select
            value={card.priority}
            disabled={readOnly}
            onValueChange={(value) => {
              const priority = cardPrioritySchema.safeParse(value);
              if (priority.success) save({ priority: priority.data });
            }}
          >
            <SelectTrigger id="card-priority">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {cardPrioritySchema.options.map((priority) => (
                <SelectItem key={priority} value={priority}>
                  {strings.priority[priority]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="card-due">{strings.card.dueDate}</FieldLabel>
          <div className="flex gap-1">
            <Input
              id="card-due"
              type="date"
              value={card.dueDate ?? ""}
              disabled={readOnly}
              onChange={(event) => {
                if (event.target.value) save({ dueDate: event.target.value });
              }}
            />
            {card.dueDate && !readOnly ? (
              <Button
                variant="ghost"
                size="icon"
                className="size-control"
                aria-label={strings.card.clearDueDate}
                onClick={() => {
                  save({ dueDate: null });
                }}
              >
                <Icon icon={X} />
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <LabelsField
        card={card}
        board={board}
        projectKey={projectKey}
        readOnly={readOnly}
        onChange={(labelIds) => {
          save({ labelIds });
        }}
      />

      <DescriptionField
        card={card}
        readOnly={readOnly}
        onSave={(description) => {
          save({ description: description.trim() === "" ? null : description });
        }}
      />

      <ChecklistField card={card} projectKey={projectKey} readOnly={readOnly} />

      <DocumentsField
        card={card}
        projectKey={projectKey}
        readOnly={readOnly}
        onChange={(documentIds) => {
          save({ documentIds });
        }}
      />

      <ActivityField card={card} />

      {readOnly ? null : (
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <Button
            variant="secondary"
            onClick={() => {
              setConfirm("archive");
            }}
          >
            <Icon icon={Archive} />
            {strings.card.archive}
          </Button>
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={() => {
              setConfirm("delete");
            }}
          >
            <Icon icon={Trash2} />
            {strings.common.delete}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={confirm === "archive" ? strings.card.archiveTitle : strings.card.deleteTitle}
        body={confirm === "archive" ? strings.card.archiveBody : strings.card.deleteBody}
        confirmLabel={confirm === "archive" ? strings.card.archive : strings.common.delete}
        pending={remove.isPending}
        onConfirm={() => {
          if (confirm) remove.mutate(confirm);
        }}
      />
    </div>
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      {state.kind === "saving" ? strings.card.saving : null}
      {state.kind === "saved" ? strings.card.saved : null}
      {state.kind === "failed" ? (
        <>
          <span className="text-destructive">{strings.card.notSaved}</span>
          <Button variant="ghost" size="sm" onClick={state.retry}>
            {strings.common.retry}
          </Button>
        </>
      ) : null}
    </span>
  );
}

function TitleField({
  card,
  readOnly,
  onSave,
}: {
  card: CardDetail;
  readOnly: boolean;
  onSave: (title: string) => void;
}) {
  const [title, setTitle] = useState(card.title);
  const [error, setError] = useState<string | null>(null);
  const saved = useRef(card.title);
  const autosave = useAutosave((value: string) => {
    if (value !== saved.current) {
      saved.current = value;
      onSave(value);
    }
  }, TEXT_SAVE_DELAY);
  const valid = (value: string) => {
    const parsed = updateCardInputSchema.shape.title.safeParse(value);
    return parsed.success ? (parsed.data ?? null) : null;
  };
  const commit = () => {
    const parsed = updateCardInputSchema.shape.title.safeParse(title);
    if (!parsed.success) {
      autosave.cancel();
      setError(parsed.error.issues[0]?.message ?? null);
      return;
    }
    setError(null);
    autosave.flush();
  };
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="card-title" className="sr-only">
        {strings.card.title}
      </label>
      <Textarea
        id="card-title"
        rows={1}
        value={title}
        readOnly={readOnly}
        maxLength={200}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "card-title-error" : undefined}
        className="min-h-0 resize-none border-transparent px-2 text-xl font-semibold hover:border-input focus:border-input"
        onChange={(event) => {
          const next = event.target.value.replace(/\n/g, " ");
          setTitle(next);
          const value = valid(next);
          if (value === null) autosave.cancel();
          else autosave.schedule(value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        onBlur={commit}
      />
      {error ? (
        <p id="card-title-error" className="px-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2" aria-labelledby={id}>
      <div className="flex min-h-control-sm items-center gap-2">
        <h3 id={id} className="text-sm font-medium">
          {title}
        </h3>
        {action ? <span className="ml-auto">{action}</span> : null}
      </div>
      {children}
    </section>
  );
}

function LabelsField({
  card,
  board,
  projectKey,
  readOnly,
  onChange,
}: {
  card: CardDetail;
  board: Board;
  projectKey: string;
  readOnly: boolean;
  onChange: (labelIds: string[]) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [color, setColor] = useState<TagColor>("sky");
  const [error, setError] = useState<string | null>(null);
  const selected = card.labelIds.flatMap(
    (id) => board.labels.find((label) => label.id === id) ?? [],
  );

  const create = useMutation({
    mutationFn: (input: { name: string; color: TagColor }) =>
      unwrap(api.api.v1.projects[":key"].labels.$post({ param: { key: projectKey }, json: input })),
    onSuccess: async (label) => {
      setName("");
      setError(null);
      onChange([...card.labelIds, label.id]);
      await queryClient.invalidateQueries({ queryKey: ["project", projectKey, "board"] });
    },
    onError: (failure) => {
      setError(
        failure instanceof ApiRequestError && failure.status === 409
          ? strings.card.labelExists
          : errorMessage(failure, strings.card.actionFailed),
      );
    },
  });

  const toggle = (labelId: string, on: boolean) => {
    onChange(on ? [...card.labelIds, labelId] : card.labelIds.filter((id) => id !== labelId));
  };

  const editor = (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          <Icon icon={Tag} />
          {strings.card.editLabels}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex flex-col gap-3">
        {board.labels.length > 0 ? (
          <ul className="flex max-h-sidebar flex-col overflow-y-auto">
            {board.labels.map((label) => (
              <li key={label.id}>
                <label className="flex h-control-sm tap-target cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-muted">
                  <Checkbox
                    checked={card.labelIds.includes(label.id)}
                    onCheckedChange={(checked) => {
                      toggle(label.id, checked === true);
                    }}
                  />
                  <ColorDot color={label.color} />
                  <span className="truncate text-base">{label.name}</span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{strings.card.noLabels}</p>
        )}
        <form
          className="flex flex-col gap-2 border-t border-border pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = createLabelInputSchema.safeParse({ name, color });
            if (!parsed.success) {
              setError(parsed.error.issues[0]?.message ?? null);
              return;
            }
            create.mutate(parsed.data);
          }}
        >
          <FieldLabel htmlFor="new-label">{strings.card.newLabel}</FieldLabel>
          <Input
            id="new-label"
            value={name}
            maxLength={40}
            placeholder={strings.card.newLabelPlaceholder}
            aria-invalid={error ? true : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <div
            className="flex flex-wrap gap-1"
            role="radiogroup"
            aria-label={strings.createProject.color}
          >
            {tagColorSchema.options.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={color === option}
                aria-label={strings.colors[option]}
                className={cn(
                  "inline-flex size-control-sm tap-target cursor-pointer items-center justify-center rounded-md border transition-fast",
                  color === option ? "border-foreground" : "border-transparent hover:bg-muted",
                )}
                onClick={() => {
                  setColor(option);
                }}
              >
                <ColorDot color={option} className="size-3" />
              </button>
            ))}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="sm" variant="secondary" loading={create.isPending}>
            <Icon icon={Plus} />
            {strings.card.addLabel}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );

  return (
    <Section id="card-labels" title={strings.card.labels} action={readOnly ? null : editor}>
      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {selected.map((label) => (
            <LabelChip key={label.id} label={label} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{strings.card.noLabels}</p>
      )}
    </Section>
  );
}

function DescriptionField({
  card,
  readOnly,
  onSave,
}: {
  card: CardDetail;
  readOnly: boolean;
  onSave: (description: string) => void;
}) {
  const [text, setText] = useState(card.description ?? "");
  const [mode, setMode] = useState<"write" | "preview">(card.description ? "preview" : "write");
  const saved = useRef(card.description ?? "");
  const autosave = useAutosave((value: string) => {
    if (value !== saved.current) {
      saved.current = value;
      onSave(value);
    }
  }, TEXT_SAVE_DELAY);
  const area = useRef<HTMLTextAreaElement>(null);
  const showPreview = readOnly || mode === "preview";

  const toggle = (
    <div
      className="inline-flex rounded-md bg-muted p-1"
      role="group"
      aria-label={strings.card.description}
    >
      {(["write", "preview"] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={mode === option}
          className="inline-flex h-6 tap-target cursor-pointer items-center rounded-sm px-2 text-sm text-muted-foreground transition-fast aria-pressed:bg-background aria-pressed:text-foreground"
          onClick={() => {
            setMode(option);
            if (option === "write") requestAnimationFrame(() => area.current?.focus());
          }}
        >
          {option === "write" ? strings.card.write : strings.card.preview}
        </button>
      ))}
    </div>
  );

  return (
    <Section
      id="card-description"
      title={strings.card.description}
      action={readOnly ? null : toggle}
    >
      {showPreview ? (
        text.trim() ? (
          <Markdown source={text} className="rounded-md border border-border p-3" />
        ) : (
          <p className="text-sm text-muted-foreground">{strings.card.emptyDescription}</p>
        )
      ) : (
        <Textarea
          ref={area}
          rows={6}
          value={text}
          maxLength={20000}
          aria-labelledby="card-description"
          placeholder={strings.card.descriptionPlaceholder}
          className="font-mono text-sm"
          onChange={(event) => {
            setText(event.target.value);
            autosave.schedule(event.target.value);
          }}
          onBlur={autosave.flush}
        />
      )}
    </Section>
  );
}

type Direction = "up" | "down";
interface ChecklistMove {
  itemId: string;
  /** Item ids in their new order, for the optimistic list. */
  order: string[];
  afterId: string | null;
  beforeId: string | null;
}

function ChecklistField({
  card,
  projectKey,
  readOnly,
}: {
  card: CardDetail;
  projectKey: string;
  readOnly: boolean;
}) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const param = { key: projectKey, number: String(card.number) };
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: cardQuery(projectKey, card.number).queryKey }),
      queryClient.invalidateQueries({ queryKey: ["project", projectKey, "board"] }),
    ]);
  const checklist = api.api.v1.projects[":key"].cards[":number"].checklist;

  const add = useMutation({
    mutationFn: (value: string) => unwrap(checklist.$post({ param, json: { text: value } })),
    onSuccess: async () => {
      setText("");
      await refresh();
    },
    onError: (failure) => {
      setError(errorMessage(failure, strings.card.actionFailed));
    },
  });
  const change = useMutation({
    mutationFn: ({ itemId, done }: { itemId: string; done: boolean }) =>
      unwrap(checklist[":itemId"].$patch({ param: { ...param, itemId }, json: { done } })),
    onSuccess: refresh,
    onError: (failure) => {
      toast.error(errorMessage(failure, strings.card.actionFailed), { duration: Infinity });
    },
  });
  const remove = useMutation({
    mutationFn: (itemId: string) =>
      send(checklist[":itemId"].$delete({ param: { ...param, itemId } })),
    onSuccess: refresh,
    onError: (failure) => {
      toast.error(errorMessage(failure, strings.card.actionFailed), { duration: Infinity });
    },
  });

  // Reorder (RIZ-105): the item moves at once; the server writes one fractional key between its
  // new neighbours, and a failed save puts the list back. Focus stays on the moved item.
  const detailKey = cardQuery(projectKey, card.number).queryKey;
  const listRef = useRef<HTMLUListElement>(null);
  const [focusAfterMove, setFocusAfterMove] = useState<{
    itemId: string;
    dir: Direction;
    index: number;
  } | null>(null);
  const reorderKey = ["checklist-reorder", card.id];
  const reorder = useMutation({
    mutationKey: reorderKey,
    mutationFn: ({ itemId, afterId, beforeId }: ChecklistMove) =>
      unwrap(
        checklist[":itemId"].$patch({ param: { ...param, itemId }, json: { afterId, beforeId } }),
      ),
    onMutate: async ({ order }: ChecklistMove) => {
      await queryClient.cancelQueries({ queryKey: detailKey });
      const previous = queryClient.getQueryData(detailKey);
      queryClient.setQueryData(detailKey, (current) => {
        if (current === undefined) return current;
        const byId = new Map(current.checklistItems.map((item) => [item.id, item]));
        const checklistItems = order.flatMap((itemId) => byId.get(itemId) ?? []);
        return { ...current, checklistItems };
      });
      return { previous };
    },
    onError: (failure, _move, context) => {
      if (context?.previous !== undefined) queryClient.setQueryData(detailKey, context.previous);
      toast.error(errorMessage(failure, strings.card.actionFailed), { duration: Infinity });
    },
    // Moves made in quick succession refetch once, after the last one, so the list never jumps
    // back to an order the server has already left.
    onSettled: async () => {
      if (queryClient.isMutating({ mutationKey: reorderKey }) <= 1) await refresh();
    },
  });
  const move = (index: number, dir: Direction) => {
    const ids = card.checklistItems.map((item) => item.id);
    const target = dir === "up" ? index - 1 : index + 1;
    const itemId = ids[index];
    if (itemId === undefined || target < 0 || target >= ids.length) return;
    const order = ids.filter((other) => other !== itemId);
    order.splice(target, 0, itemId);
    setFocusAfterMove({ itemId, dir, index: target });
    reorder.mutate({
      itemId,
      order,
      afterId: order[target - 1] ?? null,
      beforeId: order[target + 1] ?? null,
    });
  };
  useEffect(() => {
    if (focusAfterMove === null) return;
    // Wait for the list to show the item in its new place (the optimistic update is async), or
    // for the save to fail and put it back.
    const index = card.checklistItems.findIndex((item) => item.id === focusAfterMove.itemId);
    if (index !== focusAfterMove.index && reorder.isPending) return;
    // At an end the pressed button turns off, so focus goes to the other one of the same item.
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>(
      `[data-checklist-item="${focusAfterMove.itemId}"] [data-move]`,
    );
    const list = buttons === undefined ? [] : [...buttons];
    const next =
      list.find((button) => button.dataset.move === focusAfterMove.dir && !button.disabled) ??
      list.find((button) => !button.disabled);
    next?.focus();
    setFocusAfterMove(null);
  }, [focusAfterMove, card.checklistItems, reorder.isPending]);

  const done = card.checklistItems.filter((item) => item.done).length;
  const total = card.checklistItems.length;

  return (
    <Section
      id="card-checklist"
      title={strings.card.checklist}
      action={
        total > 0 ? (
          <span className="text-sm text-muted-foreground">
            {strings.board.checklist(done, total)}
          </span>
        ) : null
      }
    >
      {total > 0 ? (
        <ul ref={listRef} className="flex flex-col">
          {card.checklistItems.map((item, index) => (
            <li
              key={item.id}
              data-checklist-item={item.id}
              className="group flex items-center gap-2 rounded-md px-1 hover:bg-muted"
            >
              <label className="flex tap-target min-h-control-sm flex-1 cursor-pointer items-center gap-2">
                <Checkbox
                  checked={item.done}
                  disabled={readOnly}
                  onCheckedChange={(checked) => {
                    change.mutate({ itemId: item.id, done: checked === true });
                  }}
                />
                <span
                  className={cn(
                    "text-base break-words",
                    item.done && "text-muted-foreground line-through",
                  )}
                >
                  {item.text}
                </span>
              </label>
              {readOnly || total < 2 ? null : (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    data-move="up"
                    aria-label={strings.card.moveItemUp(item.text)}
                    title={strings.card.moveUp}
                    disabled={index === 0}
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 coarse:opacity-100"
                    onClick={() => {
                      move(index, "up");
                    }}
                  >
                    <Icon icon={ArrowUp} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    data-move="down"
                    aria-label={strings.card.moveItemDown(item.text)}
                    title={strings.card.moveDown}
                    disabled={index === total - 1}
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 coarse:opacity-100"
                    onClick={() => {
                      move(index, "down");
                    }}
                  >
                    <Icon icon={ArrowDown} />
                  </Button>
                </>
              )}
              {readOnly ? null : (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={strings.card.deleteItem(item.text)}
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 coarse:opacity-100"
                  onClick={() => {
                    remove.mutate(item.id);
                  }}
                >
                  <Icon icon={X} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {readOnly ? null : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim() === "") return;
            setError(null);
            add.mutate(text.trim());
          }}
        >
          <Input
            value={text}
            maxLength={500}
            aria-label={strings.card.checklistPlaceholder}
            placeholder={strings.card.checklistPlaceholder}
            disabled={add.isPending}
            onChange={(event) => {
              setText(event.target.value);
            }}
          />
          {error ? (
            <p role="alert" className="mt-1 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </Section>
  );
}

function DocumentsField({
  card,
  projectKey,
  readOnly,
  onChange,
}: {
  card: CardDetail;
  projectKey: string;
  readOnly: boolean;
  onChange: (documentIds: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const documents = useQuery({ ...documentsQuery(projectKey), enabled: open, staleTime: 0 });
  const linked = new Set(card.documents.map((doc) => doc.id));

  const picker = (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          <Icon icon={Link2} />
          {strings.card.linkDocument}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end">
        {documents.isPending ? (
          <Skeleton className="h-control w-full" />
        ) : documents.isError ? (
          <ErrorState
            message={errorMessage(documents.error, strings.documents.loadError)}
            onRetry={() => void documents.refetch()}
          />
        ) : documents.data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{strings.card.noDocumentsInProject}</p>
        ) : (
          <ul className="flex max-h-sidebar flex-col overflow-y-auto">
            {documents.data.items.map((doc) => (
              <li key={doc.id}>
                <label className="flex h-control-sm tap-target cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-muted">
                  <Checkbox
                    checked={linked.has(doc.id)}
                    onCheckedChange={(checked) => {
                      onChange(
                        checked === true
                          ? [...linked, doc.id]
                          : [...linked].filter((id) => id !== doc.id),
                      );
                    }}
                  />
                  <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground">
                    {strings.documents.types[doc.type]}
                  </span>
                  <span className="truncate text-base">{doc.title}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );

  return (
    <Section id="card-documents" title={strings.card.documents} action={readOnly ? null : picker}>
      {card.documents.length > 0 ? (
        <ul className="flex flex-col">
          {card.documents.map((doc) => (
            <li key={doc.id} className="flex items-center gap-2">
              <Link
                to="/p/$projectKey/docs/$documentId"
                params={{ projectKey, documentId: doc.id }}
                className="flex min-h-control-sm min-w-0 flex-1 items-center gap-2 rounded-md px-1 text-base hover:bg-muted"
              >
                <Icon icon={FileText} className="text-muted-foreground" />
                <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground">
                  {strings.documents.types[doc.type]}
                </span>
                <span className="truncate">{doc.title}</span>
              </Link>
              {readOnly ? null : (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={strings.card.unlink(doc.title)}
                  onClick={() => {
                    onChange([...linked].filter((id) => id !== doc.id));
                  }}
                >
                  <Icon icon={X} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{strings.card.noDocuments}</p>
      )}
    </Section>
  );
}

function PanelSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4" aria-busy="true">
      <span className="sr-only">{strings.common.loading}</span>
      <Skeleton className="h-6 w-3/4" />
      <Skeleton className="h-control w-full" />
      <Skeleton className="h-control w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}

/** Text fields save this long after typing stops, and at once when the field is left. */
const TEXT_SAVE_DELAY = 800;

/**
 * Debounced save for a text field (RIZ-105). `schedule` restarts the timer, `flush` saves now,
 * `cancel` drops a pending value. Leaving the panel or switching cards (J/K) flushes too, so no
 * typed text is lost.
 */
function useAutosave(save: (value: string) => void, delay: number) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const latest = useRef(save);
  useLayoutEffect(() => {
    latest.current = save;
  });
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const value = pending.current;
    pending.current = null;
    if (value !== null) latest.current(value);
  }, []);
  const schedule = useCallback(
    (value: string) => {
      pending.current = value;
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [flush, delay],
  );
  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    pending.current = null;
  }, []);
  useEffect(() => flush, [flush]);
  return { schedule, flush, cancel };
}

type HistoryEntry =
  | { kind: "activity"; item: CardDetail["activity"][number] }
  | { kind: "commit"; item: CardDetail["commits"][number] };

function activityText(entry: CardDetail["activity"][number]) {
  const priority = (value: string | null) =>
    cardPrioritySchema.safeParse(value).success
      ? strings.priority[cardPrioritySchema.parse(value)]
      : strings.priority.none;
  switch (entry.type) {
    case "created":
      return strings.card.activityCreated(entry.to);
    case "moved":
      return strings.card.activityMoved(entry.from, entry.to);
    case "priority":
      return strings.card.activityPriority(priority(entry.from), priority(entry.to));
    case "due":
      if (entry.from === null) return strings.card.activityDueSet(formatDueDate(entry.to ?? ""));
      if (entry.to === null) return strings.card.activityDueCleared(formatDueDate(entry.from));
      return strings.card.activityDueChanged(formatDueDate(entry.from), formatDueDate(entry.to));
    case "archived":
      return strings.card.activityArchived;
  }
}

/** "Aktivitas" (RIZ-109): what happened to the card and the commits that link it, newest first. */
function ActivityField({ card }: { card: CardDetail }) {
  const entries: HistoryEntry[] = [
    ...card.activity.map((item): HistoryEntry => ({ kind: "activity", item })),
    ...card.commits.map((item): HistoryEntry => ({ kind: "commit", item })),
  ].sort((a, b) => b.item.createdAt.localeCompare(a.item.createdAt));

  return (
    <Section id="card-activity" title={strings.card.activity}>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{strings.card.noActivity}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {entries.map((entry) => (
            <li key={`${entry.kind}-${entry.item.id}`} className="flex flex-col text-sm">
              <span className="line-clamp-3 break-words text-foreground">
                {entry.kind === "commit"
                  ? strings.card.activityCommit(entry.item.done)
                  : activityText(entry.item)}
              </span>
              <time
                dateTime={entry.item.createdAt}
                title={formatFullDate(entry.item.createdAt)}
                className="text-xs text-muted-foreground"
              >
                {formatRelativeDate(entry.item.createdAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
