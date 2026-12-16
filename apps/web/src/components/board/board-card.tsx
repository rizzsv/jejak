import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CardSummary, Label } from "@vaaleant/shared";
import { FileText, ListChecks } from "lucide-react";
import type { KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { strings } from "@/strings";
import { DueDate, LabelChip, PriorityIcon } from "./card-meta";
import { Icon } from "@/components/ui/icon";

interface CardViewProps {
  card: CardSummary;
  projectKey: string;
  labels: Map<string, Label>;
}

/** What a card shows on the board: number, title, labels, priority, due date, counts. */
export function CardFace({ card, projectKey, labels }: CardViewProps) {
  const cardLabels = card.labelIds.flatMap((id) => labels.get(id) ?? []);
  const hasMeta = card.dueDate !== null || card.checklist.total > 0 || card.documentCount > 0;
  return (
    <>
      <span className="flex items-start gap-2">
        <span className="min-w-0 flex-1 text-base break-words">{card.title}</span>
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
        <span className="font-mono text-xs text-muted-foreground">
          {projectKey}-{card.number}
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
 * KeyboardSensor), the pointer drags it after 4px, touch after a short press.
 */
export function SortableCard({
  card,
  projectKey,
  labels,
  dragDisabled,
  onOpen,
}: CardViewProps & { dragDisabled: boolean; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    disabled: dragDisabled,
  });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onOpen();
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
      onClick={onOpen}
      data-card-number={card.number}
      aria-label={`${projectKey}-${String(card.number)} ${card.title}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(cardClassName, "touch-manipulation", isDragging && "opacity-40")}
    >
      <CardFace card={card} projectKey={projectKey} labels={labels} />
    </div>
  );
}
