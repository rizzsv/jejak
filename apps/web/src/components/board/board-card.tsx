import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { formatCardRef } from "@vaaleant/shared";
import type { CardSummary, Label } from "@vaaleant/shared";
import { FileText, ListChecks } from "lucide-react";
import type { KeyboardEvent, MouseEvent } from "react";
import { cn } from "@/lib/cn";
import { copyCardId } from "@/lib/copy-card-id";
import { strings } from "@/strings";
import { DueDate, LabelChip, PriorityIcon } from "./card-meta";
import { Icon } from "@/components/ui/icon";

interface CardViewProps {
  card: CardSummary;
  projectKey: string;
  labels: Map<string, Label>;
}

/** A card that is still being created: shown at once, its number comes from the server. */
export function isPendingCard(card: CardSummary) {
  return card.number === 0;
}

/** Card movement on the board: 150 ms, inside the 120-200 ms of RIZ-75 (CSS drops it to ~0). */
export const CARD_TRANSITION = { duration: 150, easing: "cubic-bezier(0.16, 1, 0.3, 1)" };

function cardLabel(card: CardSummary, projectKey: string) {
  return isPendingCard(card)
    ? `${projectKey}-${strings.board.pendingId}`
    : formatCardRef(projectKey, card.number);
}

/** What a card shows on the board: title, priority, labels, ID, due date and counts (RIZ-102). */
export function CardFace({ card, projectKey, labels }: CardViewProps) {
  const cardLabels = card.labelIds.flatMap((id) => labels.get(id) ?? []);
  const hasMeta = card.dueDate !== null || card.checklist.total > 0 || card.documentCount > 0;
  const pending = isPendingCard(card);

  return (
    <>
      <span className="flex items-start gap-2">
        <span className="line-clamp-2 min-w-0 flex-1 text-base break-words">{card.title}</span>
        <PriorityIcon priority={card.priority} className="mt-px" />
      </span>
      {cardLabels.length > 0 ? (
        <span className="flex flex-wrap gap-1">
          {cardLabels.map((label) => (
            <LabelChip key={label.id} label={label} />
          ))}
        </span>
      ) : null}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span
          className={cn(
            "font-mono text-xs text-muted-foreground",
            !pending && "cursor-copy hover:text-foreground",
          )}
          title={pending ? undefined : strings.board.copyId}
          data-copy-id={pending ? undefined : ""}
        >
          {cardLabel(card, projectKey)}
        </span>
        {hasMeta ? (
          <>
            {card.dueDate ? <DueDate date={card.dueDate} /> : null}
            {card.checklist.total > 0 ? (
              <span
                className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                title={strings.board.checklist(card.checklist.done, card.checklist.total)}
              >
                <Icon icon={ListChecks} className="size-3" />
                <span aria-hidden="true">
                  {card.checklist.done}/{card.checklist.total}
                </span>
                <span className="sr-only">
                  {strings.board.checklist(card.checklist.done, card.checklist.total)}
                </span>
              </span>
            ) : null}
            {card.documentCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Icon icon={FileText} className="size-3" />
                <span aria-hidden="true">{card.documentCount}</span>
                <span className="sr-only">{strings.board.documents(card.documentCount)}</span>
              </span>
            ) : null}
          </>
        ) : null}
      </span>
    </>
  );
}

export const cardClassName =
  "flex w-full cursor-pointer flex-col gap-2 rounded-md border border-border bg-background p-3 text-left transition-fast hover:border-input";

/**
 * A card on the board. Click or Enter opens it; Space picks it up for a keyboard move (dnd-kit
 * KeyboardSensor), Shift+Left/Right moves it to the next column, the mouse drags it after 4px and
 * touch after a long press (RIZ-103).
 */
export function SortableCard({
  card,
  projectKey,
  labels,
  dragDisabled,
  lazy,
  onOpen,
  onMoveColumn,
}: CardViewProps & {
  dragDisabled: boolean;
  /** Long column: let the browser skip cards outside the viewport (RIZ-102). */
  lazy: boolean;
  onOpen: () => void;
  onMoveColumn: (direction: -1 | 1) => void;
}) {
  const pending = isPendingCard(card);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: "card" },
    disabled: dragDisabled || pending,
    transition: CARD_TRANSITION,
  });

  // A click on the ID copies it (RIZ-108); anywhere else opens the card. The ID is not a second
  // control inside the card button: keyboard users copy the selected card with Ctrl+. (Cmd+.).
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("[data-copy-id]")) {
      void copyCardId(formatCardRef(projectKey, card.number));
      return;
    }
    onOpen();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (pending) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onOpen();
      return;
    }
    const sideways = event.key === "ArrowLeft" || event.key === "ArrowRight";
    if (sideways && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (!dragDisabled) onMoveColumn(event.key === "ArrowLeft" ? -1 : 1);
      return;
    }
    listeners?.onKeyDown?.(event);
  };

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      // Stay a focusable button even when dragging is disabled (filters, archived project).
      role="button"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onClick={pending ? undefined : onClick}
      data-card-number={pending ? undefined : card.number}
      aria-busy={pending ? true : undefined}
      aria-label={`${cardLabel(card, projectKey)} ${card.title}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        cardClassName,
        "touch-manipulation",
        lazy && "card-lazy",
        pending && "cursor-progress opacity-70",
        isDragging && "opacity-40",
      )}
    >
      <CardFace card={card} projectKey={projectKey} labels={labels} />
    </div>
  );
}
