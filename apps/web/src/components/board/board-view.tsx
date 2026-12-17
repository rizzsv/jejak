import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { Announcements, DragEndEvent, DragOverEvent, DragStartEvent } from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Board, BoardColumn, Label } from "@vaaleant/shared";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api";
import { applyMove, columnItems, moveFromItems } from "@/lib/board-order";
import type { ColumnItems, Move } from "@/lib/board-order";
import { cn } from "@/lib/cn";
import { boardQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { AddCard } from "./add-card";
import { CardFace, cardClassName, SortableCard } from "./board-card";
import { matchesFilters } from "./filter-bar";
import type { BoardFilters } from "./filter-bar";

const COLUMN_PREFIX = "column:";

/**
 * Columns and cards (RIZ-102, RIZ-103). While dragging, the order lives in local state; on drop
 * the card is moved optimistically and one request writes one row. A failed move puts the card
 * back and says so. Dragging is off while filters hide cards, because the neighbours of a drop
 * would be wrong.
 */
export function BoardView({
  board,
  projectKey,
  filters,
  filtering,
  readOnly,
  addingColumnId,
  onAddingColumnChange,
  onOpenCard,
}: {
  board: Board;
  projectKey: string;
  filters: BoardFilters;
  filtering: boolean;
  readOnly: boolean;
  addingColumnId: string | null;
  onAddingColumnChange: (columnId: string | null) => void;
  onOpenCard: (number: number) => void;
}) {
  const queryClient = useQueryClient();
  const [dragItems, setDragItems] = useState<ColumnItems | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const items = dragItems ?? columnItems(board);
  const cardsById = useMemo(() => new Map(board.cards.map((card) => [card.id, card])), [board]);
  const labels = useMemo(
    () => new Map<string, Label>(board.labels.map((label) => [label.id, label])),
    [board],
  );
  const firstRun = !readOnly && board.cards.length === 0;
  const columnName = (id: string) => board.columns.find((column) => column.id === id)?.name ?? "";
  const cardName = (id: string | number) => {
    const card = cardsById.get(String(id));
    return card ? `${projectKey}-${String(card.number)}` : "";
  };
  const dragDisabled = readOnly || filtering;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const boardKey = boardQuery(projectKey).queryKey;

  const move = useMutation({
    mutationFn: ({ change }: { change: Move; previous: Board }) =>
      unwrap(
        api.api.v1.projects[":key"].cards[":number"].move.$post({
          param: { key: projectKey, number: String(cardsById.get(change.cardId)?.number ?? 0) },
          json: { columnId: change.columnId, afterId: change.afterId, beforeId: change.beforeId },
        }),
      ),
    onMutate: () => queryClient.cancelQueries({ queryKey: boardKey }),
    onError: (_error, { change, previous }) => {
      queryClient.setQueryData(boardKey, previous);
      toast.error(strings.board.moveFailed, {
        duration: Infinity,
        action: {
          label: strings.common.retry,
          onClick: () => {
            commitMove(change);
          },
        },
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: boardKey }),
  });

  /** Optimistic move: the snapshot is taken before the cache changes, so a failure restores it. */
  function commitMove(change: Move) {
    const previous = queryClient.getQueryData(boardKey) ?? board;
    queryClient.setQueryData(boardKey, applyMove(previous, change));
    move.mutate({ change, previous });
  }

  const containerOf = (id: string, current: ColumnItems) => {
    if (id.startsWith(COLUMN_PREFIX)) return id.slice(COLUMN_PREFIX.length);
    return Object.keys(current).find((column) => current[column]?.includes(id));
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setDragItems(columnItems(board));
  };

  // Crossing into another column moves the card there right away, so the list makes room.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setDragItems((current) => {
      if (!current) return current;
      const activeKey = String(active.id);
      const from = containerOf(activeKey, current);
      const to = containerOf(String(over.id), current);
      if (!from || !to || from === to) return current;
      const target = current[to] ?? [];
      const overIndex = target.indexOf(String(over.id));
      const index = overIndex === -1 ? target.length : overIndex;
      return {
        ...current,
        [from]: (current[from] ?? []).filter((id) => id !== activeKey),
        [to]: [...target.slice(0, index), activeKey, ...target.slice(index)],
      };
    });
  };

  const finish = () => {
    setDragItems(null);
    setActiveId(null);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const current = dragItems;
    if (!current || !over) {
      finish();
      return;
    }
    const activeKey = String(active.id);
    const column = containerOf(activeKey, current);
    let next = current;
    if (column) {
      const list = current[column] ?? [];
      const from = list.indexOf(activeKey);
      const to = list.indexOf(String(over.id));
      if (to !== -1 && from !== to) next = { ...current, [column]: arrayMove(list, from, to) };
    }
    const change = moveFromItems(board, next, activeKey);
    if (change) commitMove(change);
    finish();
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => strings.board.announcePickUp(cardName(active.id)),
    onDragOver: ({ active, over }) =>
      over
        ? strings.board.announceOver(
            cardName(active.id),
            columnName(containerOf(String(over.id), items) ?? ""),
          )
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? strings.board.announceDrop(
            cardName(active.id),
            columnName(containerOf(String(over.id), items) ?? ""),
          )
        : strings.board.announceCancel(cardName(active.id)),
    onDragCancel: ({ active }) => strings.board.announceCancel(cardName(active.id)),
  };

  const activeCard = activeId ? cardsById.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={finish}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: strings.board.dragInstructions },
      }}
    >
      <div
        data-scroll-restoration-id="board-columns"
        className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:snap-none md:px-6"
        aria-label={strings.board.label}
        role="region"
      >
        {board.columns.map((column, index) => {
          const ids = (items[column.id] ?? []).filter((id) => {
            const card = cardsById.get(id);
            return card !== undefined && (!filtering || matchesFilters(card, filters, projectKey));
          });
          return (
            <Column key={column.id} column={column} ids={ids} count={ids.length}>
              {ids.map((id) => {
                const card = cardsById.get(id);
                if (!card) return null;
                return (
                  <SortableCard
                    key={id}
                    card={card}
                    projectKey={projectKey}
                    labels={labels}
                    dragDisabled={dragDisabled}
                    onOpen={() => {
                      onOpenCard(card.number);
                    }}
                  />
                );
              })}
              {ids.length === 0 && !filtering ? (
                <p className="px-1 py-2 text-sm text-muted-foreground">
                  {firstRun && index === 0 ? (
                    // First-run hint (RIZ-98): only while the whole board is empty.
                    <>
                      <span className="coarse:hidden">{strings.hints.boardAddCard}</span>
                      <span className="hidden coarse:inline">{strings.board.emptyColumn}</span>
                    </>
                  ) : (
                    strings.board.emptyColumn
                  )}
                </p>
              ) : null}
              {readOnly ? null : (
                <AddCard
                  projectKey={projectKey}
                  columnId={column.id}
                  columnName={column.name}
                  open={addingColumnId === column.id}
                  onOpenChange={(open) => {
                    onAddingColumnChange(open ? column.id : null);
                  }}
                />
              )}
            </Column>
          );
        })}
      </div>
      <DragOverlay>
        {activeCard ? (
          <div className={cn(cardClassName, "cursor-grabbing border-input shadow-md")}>
            <CardFace card={activeCard} projectKey={projectKey} labels={labels} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function Column({
  column,
  ids,
  count,
  children,
}: {
  column: BoardColumn;
  ids: string[];
  count: number;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${COLUMN_PREFIX}${column.id}` });
  const headingId = `column-${column.id}`;
  return (
    <section
      aria-labelledby={headingId}
      className="flex w-column-mobile shrink-0 snap-start flex-col gap-2 rounded-lg bg-surface p-2 sm:w-column"
    >
      <h2 id={headingId} className="flex items-center gap-2 px-1 pt-1 text-sm font-medium">
        {column.name}
        <span className="text-muted-foreground">
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">, {strings.board.cardCount(count)}</span>
        </span>
      </h2>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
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
