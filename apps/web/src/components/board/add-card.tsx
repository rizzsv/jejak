import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createCardInputSchema } from "@vaaleant/shared";
import type { Board, CardDetail, CardSummary } from "@vaaleant/shared";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, unwrap } from "@/lib/api";
import { pendingCard } from "@/lib/board-order";
import { boardQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { errorMessage } from "../error-state";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Input } from "../ui/input";

let tempCounter = 0;

function summaryOf(card: CardDetail): CardSummary {
  return {
    id: card.id,
    number: card.number,
    columnId: card.columnId,
    title: card.title,
    priority: card.priority,
    dueDate: card.dueDate,
    position: card.position,
    labelIds: card.labelIds,
    checklist: card.checklist,
    documentCount: card.documentCount,
    excerpt: card.excerpt,
  };
}

/** Mutation key of card creation in a project; also used to refetch once after a burst. */
export function createCardKey(projectKey: string) {
  return ["create-card", projectKey] as const;
}

/**
 * Inline "Tambah card" at the bottom of a column (RIZ-106). The card shows at once and gets its
 * number when the server answers; the field is ready for the next title right away, so cards can
 * be typed one after another. Enter saves, Shift+Enter saves and opens the card, Esc closes.
 * Creates in a project run one at a time (mutation scope), so cards keep the order they were typed
 * in. A failed save takes the card off the board and puts its title back in the field.
 */
export function AddCard({
  projectKey,
  columnId,
  columnName,
  open,
  onOpenChange,
  onOpenCard,
}: {
  projectKey: string;
  columnId: string;
  columnName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenCard: (number: number) => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const boardKey = boardQuery(projectKey).queryKey;

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const create = useMutation({
    mutationKey: createCardKey(projectKey),
    scope: { id: `create-card:${projectKey}` },
    mutationFn: ({ value }: { value: string; tempId: string }) =>
      unwrap(
        api.api.v1.projects[":key"].cards.$post({
          param: { key: projectKey },
          json: { columnId, title: value },
        }),
      ),
    onMutate: async ({ value, tempId }) => {
      await queryClient.cancelQueries({ queryKey: boardKey });
      queryClient.setQueryData<Board>(boardKey, (board) =>
        board
          ? {
              ...board,
              cards: [...board.cards, pendingCard(board, { tempId, columnId, title: value })],
            }
          : board,
      );
    },
    onSuccess: (created, { tempId }) => {
      queryClient.setQueryData<Board>(boardKey, (board) =>
        board
          ? {
              ...board,
              cards: board.cards.map((card) => (card.id === tempId ? summaryOf(created) : card)),
            }
          : board,
      );
    },
    onError: (failure, { value, tempId }) => {
      queryClient.setQueryData<Board>(boardKey, (board) =>
        board ? { ...board, cards: board.cards.filter((card) => card.id !== tempId) } : board,
      );
      setTitle((current) => (current === "" ? value : current));
      setError(errorMessage(failure, strings.board.addCardFailed));
      onOpenChange(true);
    },
    onSettled: async () => {
      // One refetch after the last card of a burst, not one per card.
      if (queryClient.isMutating({ mutationKey: createCardKey(projectKey) }) <= 1) {
        await queryClient.invalidateQueries({ queryKey: boardKey });
      }
    },
  });

  const close = () => {
    onOpenChange(false);
    setError(null);
    requestAnimationFrame(() => opener.current?.focus());
  };

  const submit = (openAfter: boolean) => {
    const parsed = createCardInputSchema.shape.title.safeParse(title);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? strings.board.addCardFailed);
      return;
    }
    setError(null);
    setTitle("");
    tempCounter += 1;
    create.mutate(
      { value: parsed.data, tempId: `pending:${String(tempCounter)}` },
      openAfter
        ? {
            onSuccess: (created) => {
              onOpenChange(false);
              onOpenCard(created.number);
            },
          }
        : undefined,
    );
    input.current?.focus();
  };

  if (!open) {
    return (
      <Button
        ref={opener}
        variant="ghost"
        size="sm"
        className="justify-start text-muted-foreground"
        aria-label={strings.board.addCardTo(columnName)}
        onClick={() => {
          onOpenChange(true);
        }}
      >
        <Icon icon={Plus} />
        {strings.board.addCard}
      </Button>
    );
  }

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
    >
      <Input
        ref={input}
        value={title}
        maxLength={200}
        aria-label={strings.board.addCardTo(columnName)}
        placeholder={strings.board.addCardPlaceholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `add-card-error-${columnId}` : undefined}
        onChange={(event) => {
          setTitle(event.target.value);
          if (error) setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            setTitle("");
            close();
          } else if (event.key === "Enter" && event.shiftKey) {
            event.preventDefault();
            submit(true);
          }
        }}
        onBlur={() => {
          if (title.trim() === "") close();
        }}
      />
      {error ? (
        <p id={`add-card-error-${columnId}`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
