import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Account, Hint } from "@vaaleant/shared";
import { api, send } from "./api";
import { accountQuery } from "./queries";

/**
 * A first-run hint (RIZ-98): visible until the user closes it, then never again for this user on
 * any device (stored on the server). Hidden while the account is loading so it never flashes.
 */
export function useHint(hint: Hint) {
  const queryClient = useQueryClient();
  const account = useQuery(accountQuery);
  const dismiss = useMutation({
    mutationFn: () => send(api.api.v1.account.hints[":hint"].$put({ param: { hint } })),
    onMutate: () => {
      queryClient.setQueryData<Account>(accountQuery.queryKey, (current) =>
        current === undefined
          ? current
          : { ...current, dismissedHints: [...current.dismissedHints, hint] },
      );
    },
    // If the server did not store it, show the hint again rather than pretend it is saved.
    onError: () => queryClient.invalidateQueries({ queryKey: accountQuery.queryKey }),
  });
  const visible = account.data !== undefined && !account.data.dismissedHints.includes(hint);
  return {
    visible,
    dismiss: () => {
      dismiss.mutate();
    },
  };
}
