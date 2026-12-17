import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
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
import { boardSearchSchema } from "@/lib/board-search";
import { boardQuery, projectQuery } from "@/lib/queries";
import { useShortcut } from "@/lib/shortcuts";
import { strings } from "@/strings";

/*
 * Board (RIZ-99 to RIZ-106): the resume banner, filters, the five columns and the card panel.
 * The open card and the filters are URL search params, so every view can be reloaded.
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
  const visible = filtering
    ? board.cards.filter((card) => matchesFilters(card, filters, projectKey)).length
    : board.cards.length;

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

  // "C" opens "Tambah card" in the first column (RIZ-100, RIZ-97); "/" jumps to the card search.
  const firstColumnId = board.columns[0]?.id;
  useShortcut(
    "newCard",
    () => {
      if (firstColumnId) setAddingColumnId(firstColumnId);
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
            void navigate({ search: (previous) => ({ ...previous, card: number }) });
          }}
        />
      )}

      {search.card !== undefined ? (
        <CardPanel
          projectKey={projectKey}
          number={search.card}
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
