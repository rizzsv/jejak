import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { formatCardRef } from "@vaaleant/shared";
import { SearchX } from "lucide-react";
import { useEffect, useState } from "react";
import { BoardView } from "@/components/board/board-view";
import { CardPanel } from "@/components/board/card-panel";
import {
  BOARD_SEARCH_ID,
  FilterBar,
  hasFilters,
  matchesFilters,
} from "@/components/board/filter-bar";
import type { BoardFilters } from "@/components/board/filter-bar";
import { EmptyState } from "@/components/empty-state";
import { ErrorState, errorMessage } from "@/components/error-state";
import { ResumeBanner } from "@/components/resume-banner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { byPosition } from "@/lib/board-order";
import { boardSearchSchema, cardNumberFromParam } from "@/lib/board-search";
import { copyCardId } from "@/lib/copy-card-id";
import { boardQuery, projectQuery } from "@/lib/queries";
import { useShortcut } from "@/lib/shortcuts";
import { strings } from "@/strings";

/*
 * Board (RIZ-99 to RIZ-109): the resume banner, filters, the columns and the card panel. The open
 * card (`?card=JJK-12`) and the filters are URL search params, so every view can be reloaded.
 */
export const Route = createFileRoute("/_app/p/$projectKey/board")({
  validateSearch: boardSearchSchema,
  loader: ({ context, params }) =>
    context.queryClient.query({ ...boardQuery(params.projectKey), staleTime: "static" }),
  pendingComponent: BoardSkeleton,
  errorComponent: BoardError,
  component: BoardPage,
});

function BoardPage() {
  const { projectKey } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: project } = useSuspenseQuery(projectQuery(projectKey));
  const { data: board } = useSuspenseQuery(boardQuery(projectKey));
  const [addingColumnId, setAddingColumnId] = useState<string | null>(null);
  const readOnly = project.status !== "active";

  const filters: BoardFilters = { q: search.q, label: search.label, priority: search.priority };
  const filtering = hasFilters(filters);
  const shown = filtering
    ? board.cards.filter((card) => matchesFilters(card, filters, projectKey))
    : board.cards;
  const visible = shown.length;
  const openNumber =
    search.card === undefined ? undefined : cardNumberFromParam(search.card, projectKey);

  const openCard = (number: number, replace = false) => {
    void navigate({
      search: (previous) => ({ ...previous, card: formatCardRef(projectKey, number) }),
      replace,
    });
  };

  // J / K (RIZ-105): the next or previous card of the open card's column, as the board shows it.
  // Not while a menu, a select or a confirmation is open on top of the panel.
  const stepCard = (direction: 1 | -1) => {
    if (openNumber === undefined || openNumber === null) return;
    if (document.querySelector("[role=alertdialog],[role=menu],[role=listbox]")) return;
    const current = board.cards.find((card) => card.number === openNumber);
    if (!current) return;
    const column = shown
      .filter((card) => card.columnId === current.columnId && card.number > 0)
      .sort(byPosition);
    const next = column[column.findIndex((card) => card.id === current.id) + direction];
    if (next) openCard(next.number, true);
  };
  const panelOpen = openNumber !== undefined && openNumber !== null;
  useShortcut(
    "nextCard",
    () => {
      stepCard(1);
    },
    panelOpen,
  );
  useShortcut(
    "previousCard",
    () => {
      stepCard(-1);
    },
    panelOpen,
  );

  // Ctrl+. / Cmd+. (RIZ-108): the open card's ID, or the card that has focus on the board.
  useShortcut("copyCardId", () => {
    const focused = document.activeElement?.closest<HTMLElement>("[data-card-number]");
    const number = panelOpen ? openNumber : Number(focused?.dataset.cardNumber ?? Number.NaN);
    if (Number.isInteger(number) && number > 0) void copyCardId(formatCardRef(projectKey, number));
  });

  const setFilters = (next: BoardFilters) => {
    void navigate({
      search: (previous) => ({
        ...previous,
        q: next.q,
        label: next.label,
        priority: next.priority,
      }),
      replace: true,
    });
  };

  // "C" opens "Tambah card" in the column that has focus, else the first one (RIZ-106, RIZ-97);
  // "/" jumps to the card search.
  const firstColumnId = board.columns[0]?.id;
  useShortcut(
    "newCard",
    () => {
      const focused = document.activeElement?.closest<HTMLElement>("[data-column-id]");
      const columnId = focused?.dataset.columnId ?? firstColumnId;
      if (columnId) setAddingColumnId(columnId);
    },
    !readOnly,
  );
  useShortcut("filter", () => {
    document.getElementById(BOARD_SEARCH_ID)?.focus();
  });

  // The palette's "Card baru" lands here with ?new=card: open the form once, then drop the param.
  useEffect(() => {
    if (search.new !== "card") return;
    if (!readOnly && firstColumnId) setAddingColumnId(firstColumnId);
    void navigate({ search: (previous) => ({ ...previous, new: undefined }), replace: true });
  }, [search.new, readOnly, firstColumnId, navigate]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 pt-4">
      <div className="flex flex-col gap-3 px-4 md:px-6">
        {readOnly ? (
          <Alert variant="warning">
            <p>{strings.board.archived}</p>
          </Alert>
        ) : null}
        <ResumeBanner projectKey={projectKey} />
        <FilterBar filters={filters} labels={board.labels} onChange={setFilters} />
        {filtering && !readOnly ? (
          <p className="text-sm text-muted-foreground">{strings.board.dragDisabled}</p>
        ) : null}
      </div>

      {filtering && visible === 0 ? (
        <EmptyState
          icon={SearchX}
          title={strings.board.noMatchTitle}
          body={strings.board.noMatchBody}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setFilters({});
              }}
            >
              {strings.board.clearFilters}
            </Button>
          }
        />
      ) : (
        <BoardView
          board={board}
          projectKey={projectKey}
          filters={filters}
          filtering={filtering}
          readOnly={readOnly}
          addingColumnId={addingColumnId}
          onAddingColumnChange={setAddingColumnId}
          onOpenCard={(number) => {
            openCard(number);
          }}
        />
      )}

      {openNumber !== undefined ? (
        <CardPanel
          projectKey={projectKey}
          number={openNumber}
          board={board}
          readOnly={readOnly}
          onClose={() => {
            void navigate({ search: (previous) => ({ ...previous, card: undefined }) });
          }}
        />
      ) : null}
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="flex gap-3 overflow-hidden px-4 pt-4 md:px-6" aria-busy="true">
      <span className="sr-only">{strings.common.loading}</span>
      {[0, 1, 2, 3].map((column) => (
        <div
          key={column}
          className="flex w-column-mobile shrink-0 flex-col gap-2 rounded-lg bg-surface p-2 sm:w-column"
        >
          <Skeleton className="h-4 w-1/3" />
          {[0, 1, 2].map((card) => (
            <Skeleton key={card} className="h-12 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}

function BoardError({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <ErrorState
      message={errorMessage(error, strings.board.loadError)}
      onRetry={() => void router.invalidate()}
    />
  );
}
