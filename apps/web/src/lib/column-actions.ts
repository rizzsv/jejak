import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Board } from "@vaaleant/shared";
import { toast } from "sonner";
import { strings } from "@/strings";
import { api, send, unwrap } from "./api";
import { applyColumnOrder, columnMove } from "./board-order";
import { boardQuery } from "./queries";

/*
 * Column management from the board (RIZ-104), against the column API of RIZ-99. Adding,
 * renaming and deleting wait for the server (their dialogs show errors in place); a reorder is
 * optimistic and goes back with a toast if the server refuses it.
 */

const columns = api.api.v1.projects[":key"].columns;

function useBoardKey(projectKey: string) {
  return boardQuery(projectKey).queryKey;
}

export function useCreateColumn(projectKey: string) {
  const queryClient = useQueryClient();
  const boardKey = useBoardKey(projectKey);
  return useMutation({
    mutationFn: (name: string) =>
      unwrap(columns.$post({ param: { key: projectKey }, json: { name } })),
    onSuccess: (created) => {
      queryClient.setQueryData<Board>(boardKey, (board) =>
        board ? { ...board, columns: [...board.columns, created] } : board,
      );
      return queryClient.invalidateQueries({ queryKey: boardKey });
    },
  });
}

export function useRenameColumn(projectKey: string) {
  const queryClient = useQueryClient();
  const boardKey = useBoardKey(projectKey);
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      unwrap(columns[":id"].$patch({ param: { key: projectKey, id }, json: { name } })),
    onSuccess: (renamed) => {
      queryClient.setQueryData<Board>(boardKey, (board) =>
        board
          ? {
              ...board,
              columns: board.columns.map((column) => (column.id === renamed.id ? renamed : column)),
            }
          : board,
      );
      // The dashboard's "In progress" count follows the column name (DECISIONS #81).
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKey }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
      ]);
    },
  });
}

/** Moves column `id` to index `to`: optimistic, one PATCH, rollback and toast on failure. */
export function useReorderColumn(projectKey: string) {
  const queryClient = useQueryClient();
  const boardKey = useBoardKey(projectKey);
  const mutation = useMutation({
    mutationFn: ({
      id,
      afterId,
      beforeId,
    }: {
      id: string;
      afterId: string | null;
      beforeId: string | null;
      previous: Board;
    }) =>
      unwrap(
        columns[":id"].$patch({ param: { key: projectKey, id }, json: { afterId, beforeId } }),
      ),
    onMutate: () => queryClient.cancelQueries({ queryKey: boardKey }),
    onError: (_error, { previous }) => {
      queryClient.setQueryData(boardKey, previous);
      toast.error(strings.board.columnMoveFailed);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: boardKey }),
  });

  return (id: string, to: number) => {
    const previous = queryClient.getQueryData<Board>(boardKey);
    if (!previous) return false;
    const change = columnMove(previous, id, to);
    if (change === null) return false;
    queryClient.setQueryData(boardKey, applyColumnOrder(previous, change.order));
    mutation.mutate({ id, afterId: change.afterId, beforeId: change.beforeId, previous });
    return true;
  };
}

export function useDeleteColumn(projectKey: string) {
  const queryClient = useQueryClient();
  const boardKey = useBoardKey(projectKey);
  return useMutation({
    mutationFn: ({ id, moveCardsTo }: { id: string; moveCardsTo: string | undefined }) =>
      send(
        columns[":id"].$delete({
          param: { key: projectKey, id },
          query: moveCardsTo === undefined ? {} : { moveCardsTo },
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKey }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
      ]),
  });
}
