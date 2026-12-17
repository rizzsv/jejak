import {
  closestCenter,
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type {
  Announcements,
  CollisionDetection,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatCardRef } from "@vaaleant/shared";
import type { Board, BoardColumn, CardSummary, Label } from "@vaaleant/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api";
import { applyMove, columnItems, moveFromItems, moveToBottom } from "@/lib/board-order";
import type { ColumnItems, Move } from "@/lib/board-order";
import { cn } from "@/lib/cn";
import { useReorderColumn } from "@/lib/column-actions";
import { boardQuery } from "@/lib/queries";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { strings } from "@/strings";
import { AddCard } from "./add-card";
import { CARD_TRANSITION, CardFace, cardClassName, SortableCard } from "./board-card";
import {
  AddColumn,
  BoardColumnView,
  COLUMN_PREFIX,
  COLUMN_SORT_PREFIX,
  ColumnTabs,
  DeleteColumnDialog,
} from "./board-column";
import { matchesFilters } from "./filter-bar";
import type { BoardFilters } from "./filter-bar";

/** Above this many cards a column lets the browser skip cards off screen (RIZ-102). */
const LAZY_COLUMN_SIZE = 100;

type DragType = "card" | "column" | "column-body";

function dragType(data: { current?: Record<string, unknown> | undefined } | undefined) {
  return data?.current?.type as DragType | undefined;
}

/** Cards only collide with cards and column bodies; columns only with columns. */
const collisionDetection: CollisionDetection = (args) => {
  const draggingColumn = dragType(args.active.data) === "column";
  const droppableContainers = args.droppableContainers.filter(
    (container) => (dragType(container.data) === "column") === draggingColumn,
  );
  return draggingColumn
    ? closestCenter({ ...args, droppableContainers })
    : closestCorners({ ...args, droppableContainers });
};

/**
 * Columns and cards (RIZ-102 to RIZ-104). While a card is dragged its order lives in local state;
 * on drop the card moves optimistically and one request writes it. A failed move puts the card
 * back and says so. Columns are reordered by their handle the same way. Dragging cards is off
 * while filters hide cards, because the neighbours of a drop would be wrong.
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
  const reducedMotion = useReducedMotion();
  const reorderColumn = useReorderColumn(projectKey);
  const [dragItems, setDragItems] = useState<ColumnItems | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<BoardColumn | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [focusTarget, setFocusTarget] = useState<{ number: number; columnId: string } | null>(null);
  const [visibleColumn, setVisibleColumn] = useState<string | null>(board.columns[0]?.id ?? null);
  const scroller = useRef<HTMLDivElement>(null);

  const items = dragItems ?? columnItems(board);
  const cardsById = useMemo(() => new Map(board.cards.map((card) => [card.id, card])), [board]);
  const labels = useMemo(
    () => new Map<string, Label>(board.labels.map((label) => [label.id, label])),
    [board],
  );
  const totals = useMemo(() => {
    const counts = new Map<string, number>();
    for (const card of board.cards) counts.set(card.columnId, (counts.get(card.columnId) ?? 0) + 1);
    return counts;
  }, [board]);
  const firstRun = !readOnly && board.cards.length === 0;
  const columnName = (id: string) => board.columns.find((column) => column.id === id)?.name ?? "";
  const cardName = (id: string | number) => {
    const card = cardsById.get(String(id));
    return card ? formatCardRef(projectKey, card.number) : "";
  };
  const dragDisabled = readOnly || filtering;

  const sensors = useSensors(
    // Mouse and touch apart (not PointerSensor): a finger only drags after a long press, so a
    // swipe scrolls the board instead of picking up a card (RIZ-103).
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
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
    const previous = queryClient.getQueryData<Board>(boardKey) ?? board;
    queryClient.setQueryData(boardKey, applyMove(previous, change));
    move.mutate({ change, previous });
  }

  // Shift+Left/Right on a card (RIZ-103): to the bottom of the next column, focus stays with it.
  const moveCardColumn = (card: CardSummary, direction: -1 | 1) => {
    const index = board.columns.findIndex((column) => column.id === card.columnId);
    const target = board.columns[index + direction];
    if (index === -1 || target === undefined) return;
    commitMove(moveToBottom(board, card.id, target.id));
    setAnnouncement(strings.board.announceMovedTo(cardName(card.id), target.name));
    setFocusTarget({ number: card.number, columnId: target.id });
  };

  // The card remounts in its new column a render after the cache changes, so focus waits for it
  // there; a failed move (rolled back) gives up after a second.
  useEffect(() => {
    if (focusTarget === null) return undefined;
    const element = document.querySelector<HTMLElement>(
      `[data-column-id="${focusTarget.columnId}"] [data-card-number="${String(focusTarget.number)}"]`,
    );
    if (element) {
      element.focus();
      setFocusTarget(null);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setFocusTarget(null);
    }, 1000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [focusTarget, board]);

  // The tab of the column on screen is "current" on phones (RIZ-102).
  useEffect(() => {
    const root = scroller.current;
    if (!root || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const shown = entries.find((entry) => entry.isIntersecting);
        const id = (shown?.target as HTMLElement | undefined)?.dataset.columnId;
        if (id) setVisibleColumn(id);
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll("[data-column-id]").forEach((section) => {
      observer.observe(section);
    });
    return () => {
      observer.disconnect();
    };
  }, [board.columns]);

  const showColumn = (columnId: string) => {
    setVisibleColumn(columnId);
    scroller.current?.querySelector(`[data-column-id="${columnId}"]`)?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      inline: "start",
      block: "nearest",
    });
  };

  const containerOf = (id: string, current: ColumnItems) => {
    if (id.startsWith(COLUMN_PREFIX)) return id.slice(COLUMN_PREFIX.length);
    if (id.startsWith(COLUMN_SORT_PREFIX)) return id.slice(COLUMN_SORT_PREFIX.length);
    return Object.keys(current).find((column) => current[column]?.includes(id));
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    if (dragType(active.data) !== "column") setDragItems(columnItems(board));
  };

  // Crossing into another column moves the card there right away, so the list makes room.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || dragType(active.data) === "column") return;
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
    if (dragType(active.data) === "column") {
      const id = String(active.id).slice(COLUMN_SORT_PREFIX.length);
      const target = over ? containerOf(String(over.id), items) : undefined;
      const to = board.columns.findIndex((column) => column.id === target);
      if (to !== -1) reorderColumn(id, to);
      finish();
      return;
    }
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

  const isColumn = (id: string | number) => String(id).startsWith(COLUMN_SORT_PREFIX);
  const columnOf = (id: string | number) => columnName(String(id).slice(COLUMN_SORT_PREFIX.length));
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      isColumn(active.id)
        ? strings.board.announceColumnPickUp(columnOf(active.id))
        : strings.board.announcePickUp(cardName(active.id)),
    onDragOver: ({ active, over }) => {
      if (!over) return undefined;
      const target = columnName(containerOf(String(over.id), items) ?? "");
      return isColumn(active.id)
        ? strings.board.announceColumnOver(columnOf(active.id), target)
        : strings.board.announceOver(cardName(active.id), target);
    },
    onDragEnd: ({ active, over }) => {
      if (isColumn(active.id)) {
        return over
          ? strings.board.announceColumnDrop(columnOf(active.id))
          : strings.board.announceColumnCancel(columnOf(active.id));
      }
      return over
        ? strings.board.announceDrop(
            cardName(active.id),
            columnName(containerOf(String(over.id), items) ?? ""),
          )
        : strings.board.announceCancel(cardName(active.id));
    },
    onDragCancel: ({ active }) =>
      isColumn(active.id)
        ? strings.board.announceColumnCancel(columnOf(active.id))
        : strings.board.announceCancel(cardName(active.id)),
  };

  const activeCard = activeId ? cardsById.get(activeId) : undefined;
  const visibleIds = (columnId: string) =>
    (items[columnId] ?? []).filter((id) => {
      const card = cardsById.get(id);
      return card !== undefined && (!filtering || matchesFilters(card, filters, projectKey));
    });

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={finish}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: strings.board.dragInstructions },
      }}
    >
      <div className="px-4 md:px-6">
        <ColumnTabs
          columns={board.columns}
          counts={new Map(board.columns.map((column) => [column.id, visibleIds(column.id).length]))}
          active={visibleColumn}
          onSelect={showColumn}
        />
      </div>
      <div
        ref={scroller}
        data-scroll-restoration-id="board-columns"
        className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:snap-none md:px-6"
        aria-label={strings.board.label}
        role="region"
      >
        <SortableContext
          items={board.columns.map((column) => `${COLUMN_SORT_PREFIX}${column.id}`)}
          strategy={horizontalListSortingStrategy}
        >
          {board.columns.map((column, index) => {
            const ids = visibleIds(column.id);
            const lazy = ids.length > LAZY_COLUMN_SIZE;
            return (
              <BoardColumnView
                key={column.id}
                column={column}
                index={index}
                columnCount={board.columns.length}
                projectKey={projectKey}
                ids={ids}
                total={totals.get(column.id) ?? 0}
                filtering={filtering}
                readOnly={readOnly}
                onMove={(to) => {
                  reorderColumn(column.id, to);
                }}
                onDelete={() => {
                  setDeleting(column);
                }}
              >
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
                      lazy={lazy}
                      onOpen={() => {
                        onOpenCard(card.number);
                      }}
                      onMoveColumn={(direction) => {
                        moveCardColumn(card, direction);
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
                    onOpenCard={onOpenCard}
                  />
                )}
              </BoardColumnView>
            );
          })}
        </SortableContext>
        {readOnly ? null : <AddColumn projectKey={projectKey} columnCount={board.columns.length} />}
      </div>
      <DragOverlay
        dropAnimation={
          reducedMotion
            ? null
            : { duration: CARD_TRANSITION.duration, easing: CARD_TRANSITION.easing }
        }
      >
        {activeCard ? (
          <div className={cn(cardClassName, "cursor-grabbing border-input shadow-md")}>
            <CardFace card={activeCard} projectKey={projectKey} labels={labels} />
          </div>
        ) : null}
      </DragOverlay>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {deleting ? (
        <DeleteColumnDialog
          projectKey={projectKey}
          column={deleting}
          columns={board.columns}
          cardCount={totals.get(deleting.id) ?? 0}
          onClose={() => {
            setDeleting(null);
          }}
        />
      ) : null}
    </DndContext>
  );
}
