import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { COLUMN_LIMIT, createColumnInputSchema } from "@vaaleant/shared";
import type { BoardColumn } from "@vaaleant/shared";
import {
  ArrowLeft,
  ArrowRight,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { useCreateColumn, useDeleteColumn, useRenameColumn } from "@/lib/column-actions";
import { strings } from "@/strings";
import { errorMessage } from "../error-state";
import { Button } from "../ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Icon } from "../ui/icon";
import { Input } from "../ui/input";
import { Label as FieldLabel } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { CARD_TRANSITION } from "./board-card";

export const COLUMN_PREFIX = "column:";
export const COLUMN_SORT_PREFIX = "column-sort:";

const columnName = createColumnInputSchema.shape.name;

/**
 * One board column (RIZ-102, RIZ-104): a header with the name, the card count (or "3 dari 10"
 * while filtering), a drag handle to reorder it and a menu (rename, move left or right, delete).
 * The card list below is a droppable area for cards.
 */
export function BoardColumnView({
  column,
  index,
  columnCount,
  projectKey,
  ids,
  total,
  filtering,
  readOnly,
  onMove,
  onDelete,
  children,
}: {
  column: BoardColumn;
  index: number;
  columnCount: number;
  projectKey: string;
  /** Visible card ids, in order. */
  ids: string[];
  /** Live cards in the column, filtered or not. */
  total: number;
  filtering: boolean;
  readOnly: boolean;
  onMove: (to: number) => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  const [renaming, setRenaming] = useState(false);
  const sortable = useSortable({
    id: `${COLUMN_SORT_PREFIX}${column.id}`,
    data: { type: "column" },
    disabled: readOnly || renaming,
    transition: CARD_TRANSITION,
  });
  const { setNodeRef: setListRef, isOver } = useDroppable({
    id: `${COLUMN_PREFIX}${column.id}`,
    data: { type: "column-body" },
  });
  const headingId = `column-${column.id}`;
  const count = ids.length;

  return (
    <section
      ref={sortable.setNodeRef}
      aria-labelledby={headingId}
      data-column-id={column.id}
      style={{
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition,
      }}
      className={cn(
        "flex w-column-mobile shrink-0 snap-start flex-col gap-2 rounded-lg bg-surface p-2 sm:w-column",
        sortable.isDragging && "opacity-60",
      )}
    >
      <div className="flex min-h-control-sm items-center gap-1">
        {readOnly ? null : (
          <button
            type="button"
            ref={sortable.setActivatorNodeRef}
            {...sortable.attributes}
            {...sortable.listeners}
            aria-label={strings.board.columnDrag(column.name)}
            className="inline-flex size-6 tap-target shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-muted-foreground transition-fast hover:bg-muted hover:text-foreground"
          >
            <Icon icon={GripVertical} />
          </button>
        )}
        {renaming ? (
          <RenameColumn
            projectKey={projectKey}
            column={column}
            onDone={() => {
              setRenaming(false);
            }}
          />
        ) : (
          <h2
            id={headingId}
            className="flex min-w-0 flex-1 items-center gap-2 px-1 text-sm font-medium"
          >
            <span className="truncate">{column.name}</span>
            <span className="shrink-0 text-muted-foreground">
              {filtering ? (
                <>
                  <span aria-hidden="true">{strings.board.matchCount(count, total)}</span>
                  <span className="sr-only">, {strings.board.matchCountLabel(count, total)}</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">{count}</span>
                  <span className="sr-only">, {strings.board.cardCount(count)}</span>
                </>
              )}
            </span>
          </h2>
        )}
        {readOnly || renaming ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="ml-auto size-6 shrink-0"
                aria-label={strings.board.columnMenu(column.name)}
              >
                <Icon icon={MoreHorizontal} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => {
                  setRenaming(true);
                }}
              >
                <Icon icon={Pencil} />
                {strings.board.renameColumn}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={index === 0}
                onSelect={() => {
                  onMove(index - 1);
                }}
              >
                <Icon icon={ArrowLeft} />
                {strings.board.moveColumnLeft}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={index === columnCount - 1}
                onSelect={() => {
                  onMove(index + 1);
                }}
              >
                <Icon icon={ArrowRight} />
                {strings.board.moveColumnRight}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {/* The last column cannot go (RIZ-104); the reason shows right in the item. */}
              <DropdownMenuItem
                disabled={columnCount <= 1}
                className="text-destructive"
                aria-describedby={columnCount <= 1 ? `${headingId}-last` : undefined}
                onSelect={onDelete}
              >
                <Icon icon={Trash2} />
                <span className="flex flex-col">
                  {strings.board.deleteColumn}
                  {columnCount <= 1 ? (
                    <span id={`${headingId}-last`} className="text-xs text-muted-foreground">
                      {strings.board.lastColumn}
                    </span>
                  ) : null}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setListRef}
          className={cn(
            "flex min-h-12 flex-col gap-2 rounded-md transition-fast",
            isOver && "bg-muted",
          )}
        >
          {children}
        </div>
      </SortableContext>
    </section>
  );
}

/** Inline rename: Enter or leaving the field saves, Esc cancels (RIZ-104). */
function RenameColumn({
  projectKey,
  column,
  onDone,
}: {
  projectKey: string;
  column: BoardColumn;
  onDone: () => void;
}) {
  const rename = useRenameColumn(projectKey);
  const [name, setName] = useState(column.name);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    input.current?.select();
  }, []);

  const finish = () => {
    done.current = true;
    onDone();
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(`[data-column-id="${column.id}"] [aria-haspopup="menu"]`)
        ?.focus();
    });
  };

  const save = () => {
    if (done.current || rename.isPending) return;
    const parsed = columnName.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? strings.board.columnFailed);
      return;
    }
    if (parsed.data === column.name) {
      finish();
      return;
    }
    rename.mutate(
      { id: column.id, name: parsed.data },
      {
        onSuccess: finish,
        onError: (failure) => {
          setError(errorMessage(failure, strings.board.columnFailed));
        },
      },
    );
  };

  return (
    <form
      className="flex min-w-0 flex-1 flex-col gap-1"
      onSubmit={(event: SyntheticEvent) => {
        event.preventDefault();
        save();
      }}
    >
      <Input
        ref={input}
        value={name}
        maxLength={40}
        aria-label={strings.board.columnName}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `rename-${column.id}-error` : undefined}
        disabled={rename.isPending}
        className="h-control-sm"
        onChange={(event) => {
          setName(event.target.value);
          setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            finish();
          }
        }}
        onBlur={save}
      />
      {error ? (
        <p id={`rename-${column.id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * Delete a column (RIZ-104). With cards in it, the user picks where they go; the API moves them
 * and deletes the column in one batch (RIZ-99).
 */
export function DeleteColumnDialog({
  projectKey,
  column,
  columns,
  cardCount,
  onClose,
}: {
  projectKey: string;
  column: BoardColumn;
  columns: BoardColumn[];
  /** Live cards in the column. Archived ones move along to the same destination. */
  cardCount: number;
  onClose: () => void;
}) {
  const remove = useDeleteColumn(projectKey);
  const others = columns.filter((item) => item.id !== column.id);
  const [target, setTarget] = useState(others[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    remove.mutate(
      // Always name a destination: archived cards in the column move there too (RIZ-99).
      { id: column.id, moveCardsTo: target === "" ? undefined : target },
      {
        onSuccess: () => {
          toast.success(strings.board.columnDeleted(column.name));
          onClose();
        },
        onError: (failure) => {
          setError(errorMessage(failure, strings.board.columnFailed));
        },
      },
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="flex flex-col gap-4">
        <DialogTitle>{strings.board.deleteColumnTitle(column.name)}</DialogTitle>
        <DialogDescription>
          {cardCount > 0
            ? strings.board.deleteColumnBody(cardCount)
            : strings.board.deleteColumnEmpty}
        </DialogDescription>
        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          {cardCount > 0 ? (
            <div className="flex flex-col gap-1">
              <FieldLabel htmlFor="delete-column-target">
                {strings.board.deleteColumnTarget}
              </FieldLabel>
              <Select value={target} onValueChange={setTarget}>
                <SelectTrigger id="delete-column-target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {others.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {strings.common.cancel}
            </Button>
            <Button type="submit" variant="destructive" loading={remove.isPending}>
              {strings.board.deleteColumn}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** "Tambah kolom" after the last column (RIZ-104): Enter saves, Esc or an empty blur closes. */
export function AddColumn({
  projectKey,
  columnCount,
}: {
  projectKey: string;
  columnCount: number;
}) {
  const create = useCreateColumn(projectKey);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const full = columnCount >= COLUMN_LIMIT;

  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    setName("");
    setError(null);
    requestAnimationFrame(() => opener.current?.focus());
  };

  if (!open) {
    return (
      <div className="flex w-column-mobile shrink-0 snap-start flex-col gap-1 sm:w-column">
        <Button
          ref={opener}
          variant="ghost"
          className="justify-start text-muted-foreground"
          disabled={full}
          aria-describedby={full ? "add-column-limit" : undefined}
          onClick={() => {
            setOpen(true);
          }}
        >
          <Icon icon={Plus} />
          {strings.board.addColumn}
        </Button>
        {full ? (
          <p id="add-column-limit" className="px-3 text-sm text-muted-foreground">
            {strings.board.columnLimit(COLUMN_LIMIT)}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form
      className="flex w-column-mobile shrink-0 snap-start flex-col gap-1 rounded-lg bg-surface p-2 sm:w-column"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = columnName.safeParse(name);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? strings.board.columnFailed);
          return;
        }
        create.mutate(parsed.data, {
          onSuccess: () => {
            setName("");
            setError(null);
          },
          onError: (failure) => {
            setError(errorMessage(failure, strings.board.columnFailed));
          },
        });
      }}
    >
      <Input
        ref={field}
        value={name}
        maxLength={40}
        aria-label={strings.board.addColumn}
        placeholder={strings.board.addColumnPlaceholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "add-column-error" : undefined}
        disabled={create.isPending}
        onChange={(event) => {
          setName(event.target.value);
          setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            close();
          }
        }}
        onBlur={() => {
          if (name.trim() === "" && !create.isPending) close();
        }}
      />
      {error ? (
        <p id="add-column-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * Phones (RIZ-102): one column per screen, with the columns as tabs above the board. A tab scrolls
 * its column into view; the tab of the column on screen is marked current.
 */
export function ColumnTabs({
  columns,
  counts,
  active,
  onSelect,
}: {
  columns: BoardColumn[];
  counts: Map<string, number>;
  active: string | null;
  onSelect: (columnId: string) => void;
}) {
  return (
    <nav aria-label={strings.board.columnsNav} className="-mx-4 overflow-x-auto px-4 sm:hidden">
      <ul className="flex gap-1">
        {columns.map((column) => (
          <li key={column.id} className="shrink-0">
            <button
              type="button"
              aria-current={active === column.id ? "true" : undefined}
              className="inline-flex h-control-sm tap-target items-center gap-1 rounded-md px-3 text-sm text-muted-foreground transition-fast hover:bg-muted aria-[current=true]:bg-muted aria-[current=true]:font-medium aria-[current=true]:text-foreground"
              onClick={() => {
                onSelect(column.id);
              }}
            >
              {column.name}
              <span className="text-muted-foreground">{counts.get(column.id) ?? 0}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
